import { mountAuthUI, createDemoService } from "./auth-ui.js";
import "./styles.css";

// Live demo: seed one account, surface mailed tokens in a banner so you can
// copy them straight into the reset form.
const banner = document.getElementById("mail-banner");
const service = createDemoService(({ email, token }) => {
  banner.hidden = false;
  banner.textContent = `📧 Reset token for ${email}: ${token}`;
});

await service.register("admin@example.com", "Sup3rSecret!");
mountAuthUI(document.getElementById("app"), service);
