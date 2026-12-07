"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

function cleanEmblem(bitmap: ImageBitmap): string | null {
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  const data = pixels.data;
  const visited = new Uint8Array(width * height);
  const queue: number[] = [];

  // Remove light background connected to the edges, preserving the white emblem details.
  function clear(x: number, y: number) {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const pixel = y * width + x;
    if (visited[pixel]) return;
    visited[pixel] = 1;
    const index = pixel * 4;
    const darkest = Math.min(data[index], data[index + 1], data[index + 2]);
    const brightest = Math.max(data[index], data[index + 1], data[index + 2]);
    if (data[index + 3] === 0 || (darkest >= 218 && brightest - darkest <= 24)) {
      data.fill(0, index, index + 4);
      queue.push(pixel);
    }
  }

  for (let x = 0; x < width; x++) { clear(x, 0); clear(x, height - 1); }
  for (let y = 0; y < height; y++) { clear(0, y); clear(width - 1, y); }
  for (let i = 0; i < queue.length; i++) {
    const x = queue[i] % width;
    const y = Math.floor(queue[i] / width);
    clear(x - 1, y); clear(x + 1, y); clear(x, y - 1); clear(x, y + 1);
  }

  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= 12) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) return null;

  // A full brand sheet can also contain the option title and a separate wordmark.
  // Select its connected, portrait-shaped emblem so the sidebar wordmark stays legible.
  const scanned = new Uint8Array(width * height);
  let total = 0;
  let largest = { count: 0, left, right, top, bottom };
  for (let start = 0; start < scanned.length; start++) {
    if (scanned[start] || data[start * 4 + 3] <= 35) continue;
    const component = [start];
    scanned[start] = 1;
    const bounds = { count: 0, left: width, right: -1, top: height, bottom: -1 };
    function visit(x: number, y: number) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const pixel = y * width + x;
      if (scanned[pixel] || data[pixel * 4 + 3] <= 35) return;
      scanned[pixel] = 1;
      component.push(pixel);
    }
    for (let i = 0; i < component.length; i++) {
      const x = component[i] % width;
      const y = Math.floor(component[i] / width);
      bounds.left = Math.min(bounds.left, x); bounds.right = Math.max(bounds.right, x);
      bounds.top = Math.min(bounds.top, y); bounds.bottom = Math.max(bounds.bottom, y);
      visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
    }
    bounds.count = component.length;
    total += bounds.count;
    if (bounds.count > largest.count) largest = bounds;
  }
  const emblemRatio = (largest.right - largest.left + 1) / (largest.bottom - largest.top + 1);
  if (emblemRatio >= .62 && emblemRatio <= 1.25 && largest.count >= total * .45) {
    left = Math.max(left, largest.left - 1); right = Math.min(right, largest.right + 1);
    top = Math.max(top, largest.top - 1); bottom = Math.min(bottom, largest.bottom + 1);
  }

  const cropped = document.createElement("canvas");
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;
  cropped.getContext("2d")?.putImageData(pixels, -left, -top);
  return cropped.toDataURL("image/png");
}

export function BrandEmblem() {
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/brand/logo-odontobrain.png", { signal: controller.signal });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return;
        const bitmap = await createImageBitmap(await response.blob());
        try {
          if (!controller.signal.aborted) setImage(cleanEmblem(bitmap));
        } finally {
          bitmap.close();
        }
      } catch {
        // The SVG emblem is already rendered.
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return <Image src={image ?? "/brand/logo-odontobrain.svg"} alt="" width={39} height={43} unoptimized className="h-[43px] w-[39px] shrink-0 object-contain" />;
}
