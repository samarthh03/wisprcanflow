import "../public/voice-orb.css";
import "../src/style.css";
import "../src/patient.css";
import "../public/responsive.css";
import "../public/polish.css";
export const metadata = {
  title: "Our solution | Speech practice",
  description:
    "A thoughtful space for daily speech practice, guided in your language.",
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#173e72",
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
