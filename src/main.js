import "./assets/app.scss";
import { createApp, h } from "vue";
import App from "./App.vue";

import Generic from "./components/services/Generic.vue";
import { installToastApi } from "./utils/toast.js";

installToastApi();

const app = createApp(App);

app
  .component("Generic", Generic)
  .component("DynamicStyle", (_props, context) => {
    return h("style", {}, context.slots);
  });

app.mount("#app-mount");
