import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.gowera.gestionstock",
  appName: "Gestion Stock",
  webDir: "dist/android",
  server: {
    url: "https://application-gestion-boutique-gamma.vercel.app/auth",
    allowNavigation: ["application-gestion-boutique-gamma.vercel.app"],
  },
};

export default config;
