// Aset gambar COCOWISE. Diimpor langsung (bukan glob) agar nama file salah
// langsung terdeteksi saat build, bukan menjadi broken image saat runtime.
import logo from "./assets/logo.png";
import coklat from "./assets/coklat.jpg";
import petani from "./assets/petani_coklat.jpg";
import pohon from "./assets/pohon_coklat.jpg";

export const ASSETS = { logo, coklat, petani, pohon };
