import type { MetadataRoute } from "next";

// Used by "Add to Home Screen" so the app opens full screen with its own name and icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Laundry AI",
    short_name: "Laundry AI",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
