import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.a2s.creator", // Play Store package name: can't change after the first upload
  appName: "A2S",
  webDir: "out",
  android: {
    // Local testing against http://10.0.2.2:8001 (the emulator's view of your Mac). Production uses https.
    allowMixedContent: process.env.NODE_ENV !== "production",
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ["google.com", "phone"],
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
