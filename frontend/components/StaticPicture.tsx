import { getImageProps, type ImageProps } from "next/image";

/** Static, lazy pictures need the optimized sources but no image lifecycle JS. */
export default function StaticPicture({
  alt, ...options
}: Pick<ImageProps, "alt" | "src" | "title" | "className" | "width" | "height" | "fill" | "sizes" | "quality">) {
  const { props } = getImageProps({ ...options, alt });
  return (
    <picture className="contents">
      <img {...props} alt={alt} />
    </picture>
  );
}
