import type { ImageLoaderProps } from "next/image";

export default function photoLoader({ src, width }: ImageLoaderProps) {
  return /^\/api\/media\/[a-f\d]{24}$/i.test(src) ? `${src}?w=${width}` : src;
}
