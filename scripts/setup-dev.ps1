# scripts/setup-dev.ps1
#
# One-shot Discourse dev/test bootstrap for Windows + WSL2.
#
# WHAT IT DOES (idempotent — re-running is safe):
#   1. Verifies it is running elevated (Administrator).
#   2. Installs WSL2 with Ubuntu 22.04 if not present.
#   3. Inside Ubuntu:
#        - apt installs build deps, Postgres 15, Redis, libpq-dev, imagemagick,
#          libvips, libjemalloc2, git, curl, brotli.
#        - Installs rbenv + ruby-build, installs the Ruby version requested by
#          this repo's Gemfile (~> 3.4), sets it as global.
#        - Installs bundler, runs `bundle install` against this repo.
#        - Creates the `discourse` postgres role + test database.
#        - Runs `bin/rake db:test:prepare`.
#        - Runs `bin/rspec spec/models/report_spec.rb -e deleted_posts`.
#        - Runs `bin/rspec spec/models/report_spec.rb -e recovered_posts`.
#        - Runs `bin/rubocop` on the four files this enhancement touched.
#
# HOW TO USE:
#   Right-click PowerShell -> "Run as Administrator", then:
#     Set-ExecutionPolicy -Scope Process Bypass
#     cd C:\Users\admin\codebase\modelA\discourse
#     .\scripts\setup-dev.ps1
#
# Output is tee'd to scripts\setup-dev.log so you can re-read it after.

$ErrorActionPreference = 'Stop'
$logFile = Join-Path $PSScriptRoot 'setup-dev.log'
Start-Transcript -Path $logFile -Append | Out-Null

function Section($msg) {
  Write-Host ""
  Write-Host "==> $msg" -ForegroundColor Cyan
}

function Require-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $p  = New-Object Security.Principal.WindowsPrincipal($id)
  if (-not $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Error "This script must be run from an elevated (Administrator) PowerShell."
    exit 1
  }
}

function Run-Wsl([string]$cmd) {
  # Run a bash command inside the default WSL distro, surfacing the real exit code.
  wsl.exe -- bash -lc $cmd
  if ($LASTEXITCODE -ne 0) {
    Write-Error "WSL command failed (exit $LASTEXITCODE): $cmd"
    exit $LASTEXITCODE
  }
}

Require-Admin

Section "1/4  Ensure WSL2 + Ubuntu-22.04 is installed"
$distros = (wsl.exe -l -q 2>$null) -join "`n"
if ($distros -notmatch 'Ubuntu') {
  Write-Host "Installing Ubuntu-22.04 under WSL2 (this may trigger a reboot the first time)..."
  wsl.exe --install -d Ubuntu-22.04
  Write-Host "If Windows asks you to reboot, do so, then re-run this script." -ForegroundColor Yellow
} else {
  Write-Host "WSL distro already present: $distros"
}

Section "2/4  Provision Ubuntu (apt + Postgres + Redis + rbenv + Ruby + bundler)"

# Translate the Windows repo path to a WSL path once and reuse it.
$repoWin = (Resolve-Path .).Path
$repoWsl = (wsl.exe wslpath -a $repoWin).Trim()
Write-Host "Repo (WSL path): $repoWsl"

$bootstrap = @"
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

# --- apt packages ----------------------------------------------------------
sudo apt-get update -y
sudo apt-get install -y --no-install-recommends \
  build-essential git curl ca-certificates pkg-config \
  autoconf bison libssl-dev libreadline-dev zlib1g-dev libyaml-dev \
  libncurses5-dev libffi-dev libgdbm-dev libdb-dev uuid-dev \
  postgresql postgresql-contrib libpq-dev \
  redis-server \
  imagemagick libvips libjemalloc2 \
  brotli gnupg lsb-release

# --- services --------------------------------------------------------------
sudo service postgresql start
sudo service redis-server start

# --- postgres role + DB ----------------------------------------------------
sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='discourse'" | grep -q 1 \
  || sudo -u postgres psql -c "CREATE ROLE discourse SUPERUSER LOGIN PASSWORD 'discourse';"
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='discourse_test'" | grep -q 1 \
  || sudo -u postgres createdb -O discourse discourse_test

# --- rbenv + ruby-build ----------------------------------------------------
if [ ! -d "\$HOME/.rbenv" ]; then
  git clone https://github.com/rbenv/rbenv.git "\$HOME/.rbenv"
  git clone https://github.com/rbenv/ruby-build.git "\$HOME/.rbenv/plugins/ruby-build"
fi
grep -qxF 'export PATH="\$HOME/.rbenv/bin:\$PATH"' "\$HOME/.bashrc" \
  || echo 'export PATH="\$HOME/.rbenv/bin:\$PATH"' >> "\$HOME/.bashrc"
grep -qxF 'eval "\$(rbenv init - bash)"' "\$HOME/.bashrc" \
  || echo 'eval "\$(rbenv init - bash)"' >> "\$HOME/.bashrc"
export PATH="\$HOME/.rbenv/bin:\$PATH"
eval "\$(rbenv init - bash)"

# Discourse's Gemfile says ruby '~> 3.4'. Install the latest 3.4.x rbenv knows.
RUBY_VERSION="\$(rbenv install -l 2>/dev/null | grep -E '^\\s*3\\.4\\.[0-9]+\$' | tail -1 | tr -d ' ')"
if [ -z "\$RUBY_VERSION" ]; then RUBY_VERSION=3.4.4; fi
echo "Target Ruby: \$RUBY_VERSION"
rbenv versions --bare | grep -qx "\$RUBY_VERSION" || rbenv install "\$RUBY_VERSION"
rbenv global "\$RUBY_VERSION"
hash -r
ruby --version

gem install bundler --no-document

# --- bundle install --------------------------------------------------------
cd "$repoWsl"
bundle config set --local path 'vendor/bundle'
bundle install --jobs 4 --retry 3

# --- prepare test DB -------------------------------------------------------
export RAILS_ENV=test
export DISCOURSE_DEV_DB=discourse_test
bin/rake db:create db:migrate db:test:prepare || bin/rake db:test:prepare
"@

Run-Wsl $bootstrap

Section "3/4  Run rspec for the new reports"
Run-Wsl @"
set -euo pipefail
export PATH="\$HOME/.rbenv/bin:\$PATH"; eval "\$(rbenv init - bash)"
cd "$repoWsl"
bin/rspec spec/models/report_spec.rb -e deleted_posts
bin/rspec spec/models/report_spec.rb -e recovered_posts
"@

Section "4/4  Run rubocop on the four touched files"
Run-Wsl @"
set -euo pipefail
export PATH="\$HOME/.rbenv/bin:\$PATH"; eval "\$(rbenv init - bash)"
cd "$repoWsl"
bin/rubocop \
  app/models/report.rb \
  app/models/concerns/reports/deleted_posts.rb \
  app/models/concerns/reports/recovered_posts.rb \
  spec/models/report_spec.rb
"@

Write-Host ""
Write-Host "ALL GREEN. Log: $logFile" -ForegroundColor Green
Stop-Transcript | Out-Null
