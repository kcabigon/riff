import Image from "next/image";

/** A photo at its full resolution: next/image would shrink it for screens. */
export function FullPhoto({
  src,
  focus,
  drawn,
}: {
  src: string;
  focus?: [number, number];
  // Address of a recolored copy to show in its place
  drawn?: string | null;
}) {
  return (
    <Image
      src={drawn ?? src}
      data-photo={src}
      alt=""
      fill
      unoptimized
      loading="eager"
      style={{
        objectFit: "cover",
        objectPosition: focus ? `${focus[0]}% ${focus[1]}%` : undefined,
      }}
    />
  );
}
