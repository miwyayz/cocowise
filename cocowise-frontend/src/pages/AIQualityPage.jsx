import { useEffect, useMemo, useState } from "react";
import { predictQuality } from "../services/api";
import AssetImage from "../components/AssetImage";
import { EmptyState, PageHeading, Panel, ProgressBar, StatusBadge } from "../components/common";
import Icon from "../components/Icon";
import { useToast } from "../components/Toast";
import { cx } from "../lib/format";

const classDescriptions = {
  Good: "Biji kakao dengan kualitas baik.",
  Broken: "Biji kakao mengalami kerusakan atau pecah.",
  Bare: "Biji kakao dengan kategori Bare.",
  Moldy: "Biji kakao dengan indikasi pertumbuhan jamur.",
  Slaty: "Biji kakao dengan karakteristik Slaty."
};

const qualityClasses = Object.keys(classDescriptions);

// Harus sama dengan yang diterima backend (routers/ai_quality.py).
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

export default function AIQualityPage() {
  const toast = useToast();
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const selectFile = (file) => {
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Format file harus JPG, JPEG, PNG, atau WEBP.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Ukuran gambar maksimal 10 MB.");
      return;
    }
    if (file.size === 0) {
      setError("File gambar kosong.");
      return;
    }

    setImage(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setError("");
  };

  const handleAnalyze = async () => {
    if (!image) {
      setError("Unggah foto biji kakao terlebih dahulu.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await predictQuality(image);
      setResult(response.data);
      toast.success("Analisis kualitas selesai.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setImage(null);
    setPreview(null);
    setResult(null);
    setError("");
  };

  const confidencePercent = result ? Number(result.confidence_percent ?? result.confidence * 100) : 0;

  const sortedProbabilities = useMemo(
    () => (result?.probabilities ? Object.entries(result.probabilities).sort((a, b) => b[1] - a[1]) : []),
    [result]
  );

  return (
    <>
      <PageHeading
        title="AI Quality Scanner"
        description="Identifikasi kualitas biji kakao dari foto menggunakan model EfficientNetB0."
      />

      <div className="scanner-layout">
        <Panel title="Unggah Foto Biji Kakao" subtitle="Pilih foto biji kakao untuk dianalisis oleh sistem kecerdasan buatan.">
          <label
            className={cx("upload-zone", dragging && "dragging", preview && "has-preview")}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files?.[0]); }}
          >
            {preview ? (
              <img src={preview} alt="Pratinjau biji kakao" className="upload-preview" />
            ) : (
              <div className="upload-placeholder">
                <span className="upload-icon"><Icon name="upload" size={26} /></span>
                <strong>Klik atau seret foto ke sini</strong>
                <span>JPG, JPEG, PNG, atau WEBP · maksimal 10 MB</span>
              </div>
            )}

            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = ""; }}
            />
          </label>

          {image && <p className="file-name"><Icon name="image" size={15} /> {image.name}</p>}

          <div className="button-group">
            <button type="button" className="primary-button" onClick={handleAnalyze} disabled={!image || loading}>
              {loading ? "Menganalisis…" : "Analisis kualitas"}
            </button>
            <button type="button" className="secondary-button" onClick={handleReset} disabled={loading || (!image && !result && !error)}>
              Reset
            </button>
          </div>

          {error && (
            <div className="inline-error" role="alert">
              <Icon name="alert" size={18} />
              <span>{error}</span>
            </div>
          )}
        </Panel>

        <Panel title="Hasil Klasifikasi">
          {!result && !loading && (
            <EmptyState
              icon="search"
              text="Hasil prediksi akan tampil di sini setelah analisis selesai."
              action={<AssetImage name="coklat" alt="Contoh biji kakao" className="empty-photo" />}
            />
          )}

          {loading && (
            <div className="result-loading" aria-live="polite">
              <span className="spinner" />
              <p>Model sedang memproses gambar. Mohon tunggu.</p>
            </div>
          )}

          {result && !loading && (
            <div className="result-content" aria-live="polite">
              <div className={cx("result-class", result.predicted_class !== "Good" && "attention")}>
                <span>Kelas prediksi</span>
                <h3>{result.predicted_class}</h3>
                <p>{classDescriptions[result.predicted_class]}</p>
              </div>

              <div className="result-confidence">
                <div>
                  <span>Confidence</span>
                  <strong>{confidencePercent.toFixed(2)}%</strong>
                </div>
                <StatusBadge tone={result.is_uncertain ? "warning" : "success"}>
                  {result.is_uncertain ? "Prediksi kurang meyakinkan" : "Prediksi cukup meyakinkan"}
                </StatusBadge>
              </div>

              <h4 className="subheading">Probabilitas setiap kelas</h4>

              {sortedProbabilities.map(([name, value]) => (
                <div className="probability" key={name}>
                  <div className="probability-label">
                    <span>{name}</span>
                    <strong>{(value * 100).toFixed(2)}%</strong>
                  </div>
                  <ProgressBar value={value * 100} tone={name === result.predicted_class ? "leaf" : "muted"} />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Kategori Klasifikasi">
        <div className="category-grid">
          {qualityClasses.map((item) => (
            <div className="category-item" key={item}>
              <strong>{item}</strong>
              <span>{classDescriptions[item]}</span>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
