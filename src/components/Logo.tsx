import { useLogo } from "@/lib/logo";

export function Logo({ className = "h-9 w-auto object-contain", alt = "Embala rápido" }: { className?: string; alt?: string }) {
  const src = useLogo();
  return <img src={src} alt={alt} className={className} />;
}
