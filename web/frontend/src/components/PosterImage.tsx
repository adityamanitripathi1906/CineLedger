import { useState } from "react";

interface PosterImageProps {
  src: string;
  title: string;
  year?: number | null;
  director?: string;
  genreLabel?: string | null;
}

export function PosterImage({ src, title, year, director, genreLabel }: PosterImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="poster-fallback" aria-label={title}>
        <div className="poster-fallback-year">
          {year ?? "ARCHIVAL"} {genreLabel ? `· ${genreLabel.split(" · ")[0].toUpperCase()}` : ""}
        </div>
        <div className="poster-fallback-title">{title}</div>
        <div className="poster-fallback-dir">{director && director !== "Unknown" ? `Dir. ${director}` : "TMDB Archive"}</div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      className="poster-img"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
