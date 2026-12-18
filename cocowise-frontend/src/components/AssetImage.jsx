import { useState } from "react";
import { ASSETS } from "../assets";

// Menampilkan gambar dari folder assets. Bila gagal dimuat, memakai `fallback`
// sehingga tidak pernah muncul ikon gambar rusak.
export default function AssetImage({ name, alt = "", className, fallback = null, ...rest }) {
  const [failed, setFailed] = useState(false);
  const src = ASSETS[name];

  if (!src || failed) return fallback;

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      decoding="async"
      onError={() => setFailed(true)}
      {...rest}
    />
  );
}
