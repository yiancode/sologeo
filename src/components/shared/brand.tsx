import Image from "next/image";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

export function Brand() {
  return (
    <Link href="/" className="site-brand">
      <Image src="/landing/mark.png" width={32} height={32} alt="" />
      {siteConfig.name}
    </Link>
  );
}
