"use client";

import Image from "next/image";
import { useState } from "react";
import { MdPlayArrow, MdPlayCircleOutline, MdZoomIn } from "react-icons/md";
import { IconButton } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ProductGalleryProps {
  images: string[];
  alt: string;
  videoUrl?: string;
  videoLabel?: string;
  className?: string;
}

export function ProductGallery({ images, alt, videoUrl, videoLabel = "Watch Lace Melt & Movement", className }: ProductGalleryProps) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);

  return (
    <div className={cn("flex flex-col-reverse gap-gutter-md md:flex-row", className)}>
      <div className="flex gap-gutter-sm md:w-24 md:flex-col">
        {images.map((src, i) => (
          <button
            key={src + i}
            type="button"
            onClick={() => setActive(i)}
            aria-label={`Show image ${i + 1}`}
            aria-current={i === active}
            className={cn(
              "relative aspect-[3/4] w-20 overflow-hidden rounded-sm md:w-full cursor-pointer",
              i === active ? "border-2 border-primary" : "border border-outline-variant",
            )}
          >
            <Image src={src} alt="" fill sizes="96px" className="object-cover" />
          </button>
        ))}
        {videoUrl && (
          <a
            href={videoUrl}
            className="flex aspect-[3/4] w-20 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant bg-surface-container md:w-full"
          >
            <MdPlayCircleOutline className="text-headline-md text-secondary" aria-hidden />
            <span className="text-label-sm">Video</span>
          </a>
        )}
      </div>

      <div className="relative aspect-[4/5] flex-1 overflow-hidden rounded-sm border border-outline-variant bg-surface-container-low">
        <Image
          src={images[active]}
          alt={alt}
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className={cn("object-cover transition-transform duration-300", zoom && "scale-150")}
        />
        <div className="absolute inset-x-4 bottom-4 flex items-center justify-between">
          {videoUrl ? (
            <a
              href={videoUrl}
              className="inline-flex items-center gap-gutter-xs rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-label-md"
            >
              <MdPlayArrow className="text-title-md text-secondary" aria-hidden />
              {videoLabel}
            </a>
          ) : (
            <span />
          )}
          <IconButton
            label={zoom ? "Zoom out" : "Zoom image"}
            icon={<MdZoomIn />}
            shape="round"
            aria-pressed={zoom}
            onClick={() => setZoom((z) => !z)}
          />
        </div>
      </div>
    </div>
  );
}
