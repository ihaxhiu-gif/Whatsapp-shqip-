import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "al.whatsappshqip.e2ee",
  appName: "WhatsApp Shqip",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
