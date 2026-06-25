import "zone.js";
import { bootstrapApplication } from "@angular/platform-browser";
import { DeletedPostsComponent } from "./deleted-posts.component";

bootstrapApplication(DeletedPostsComponent).catch((err) => console.error(err));
