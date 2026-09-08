import { useBranding, useLogo } from "@/lib/branding";

export function Logo({ className = "h-9 w-auto object-contain", alt }: { className?: string; alt?: string }) {
  const src = useLogo();
  const { name } = useBranding();
  return <img src={src} alt={alt ?? name} className={className} />;
}
