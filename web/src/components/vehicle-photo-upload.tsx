"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { ImagePlus, Upload } from "lucide-react";

type Photo = {
  id: string;
  file: File;
  preview: string;
  fileName: string;
  status: "pending" | "uploaded" | "error";
};

type Props = {
  shopId: string;
  vehicleId: string;
  vehicleSaved: boolean;
  disabled: boolean;
  onPendingChange: (pending: boolean) => void;
};

export function VehiclePhotoUpload({
  shopId,
  vehicleId,
  vehicleSaved,
  disabled,
  onPendingChange,
}: Props) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState("");
  const previewUrls = useRef(new Set<string>());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasPending = photos.some((photo) => photo.status !== "uploaded");

  useEffect(() => {
    onPendingChange(hasPending || isUploading);
  }, [hasPending, isUploading, onPendingChange]);

  useEffect(() => {
    const urls = previewUrls.current;

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function handleSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";

    if (files.length === 0) return;

    if (
      files.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size === 0 ||
          file.size > 5 * 1024 * 1024
      )
    ) {
      setMessage("請選擇 JPEG、PNG 或 WebP，每張須大於 0 且不超過 5 MB。");
      return;
    }

    const added: Photo[] = files.map((file) => {
      const id = crypto.randomUUID();
      const extension =
        file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : "jpg";

      const preview = URL.createObjectURL(file);
      previewUrls.current.add(preview);

      return {
        id,
        file,
        preview,
        fileName: `${id}.${extension}`,
        status: "pending",
      };
    });

    setPhotos((current) => [...current, ...added]);
    setMessage("");
  }

  function removeSelection(photo: Photo) {
    URL.revokeObjectURL(photo.preview);
    previewUrls.current.delete(photo.preview);
    setPhotos((current) => current.filter((item) => item.id !== photo.id));
  }

  function updateStatus(id: string, status: Photo["status"]) {
    setPhotos((current) =>
      current.map((photo) =>
        photo.id === id ? { ...photo, status } : photo
      )
    );
  }

  async function handleUpload() {
    if (disabled || !vehicleSaved || isUploading || !hasPending) return;

    setIsUploading(true);
    setMessage("");

    try {
      const supabase = createClient();
      const storage = supabase.storage.from("vehicle-photos");
      const folder = `${shopId}/${vehicleId}`;
      let failed = 0;

      for (const photo of photos.filter(
        (item) => item.status !== "uploaded"
      )) {
        try {
          // 重試沿用同一個檔名，不覆蓋既有照片
          const { error } = await storage.upload(
            `${folder}/${photo.fileName}`,
            photo.file,
            {
              contentType: photo.file.type,
              upsert: false,
            }
          );

          if (error) {
            // 回應失敗時，檔案可能已上傳，先確認實際結果
            const { data, error: checkError } = await storage.list(folder, {
              search: photo.fileName,
              limit: 1,
            });

            if (
              checkError ||
              !data?.some((item) => item.name === photo.fileName)
            ) {
              throw new Error("無法確認照片上傳結果");
            }
          }
          const { data: recorded, error: recordError } =
            await supabase.rpc("record_vehicle_photo_upload", {
              p_shop_id: shopId,
              p_vehicle_id: vehicleId,
              p_file_name: photo.fileName,
            });

          if (recordError || recorded !== true) {
            throw new Error("尚未完成照片上傳確認");
          }
          updateStatus(photo.id, "uploaded");
        } catch {
          failed += 1;
          updateStatus(photo.id, "error");
        }
      }

      setMessage(
        failed > 0
          ? `${failed} 張照片尚未完成上傳或編輯者紀錄，請確認網路與照片權限後重試。`
          : "照片已上傳，最近編輯者已更新。"
      );
    } catch {
      setMessage("無法確認上傳結果，請確認網路後重試。");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="mt-6 space-y-4 rounded-lg border p-4">
      <div>
        <h3 className="font-semibold">車輛照片（選填）</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          支援 JPEG、PNG、WebP，每張最多 5 MB。
        </p>
      </div>

      <div className="space-y-3">
        <input
          ref={fileInputRef}
          id={`vehicle-photos-${vehicleId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={disabled || isUploading}
          onChange={handleSelection}
          aria-label="選擇車輛圖片"
          className="hidden"
        />

        <Button
          type="button"
          variant="outline"
          disabled={disabled || isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="min-h-11 gap-2 border-blue-200 px-4 text-blue-700 hover:bg-blue-50"
        >
          <ImagePlus aria-hidden="true" className="size-5" />
          新增圖片
        </Button>

        <p className="text-sm text-muted-foreground">
          可一次選取多張，選取後會顯示縮圖。
        </p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo) => (
          <li key={photo.id} className="overflow-hidden rounded-lg border">
            <div className="relative aspect-[4/3] bg-muted">
              <Image
                src={photo.preview}
                alt={photo.file.name}
                fill
                unoptimized
                sizes="(max-width: 640px) 100vw, 33vw"
                className="object-contain"
              />
            </div>

            <div className="space-y-2 p-3">
              <p className="truncate text-sm">{photo.file.name}</p>
              <p className="text-sm text-muted-foreground">
                {photo.status === "uploaded"
                  ? "已上傳"
                  : photo.status === "error"
                    ? "尚未確認，請重試"
                    : "待上傳"}
              </p>

              {photo.status !== "uploaded" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled || isUploading}
                  onClick={() => removeSelection(photo)}
                >
                  移除選取
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <p className="text-sm text-muted-foreground">
        {vehicleSaved
          ? "車輛已建立，可以上傳照片。"
          : "可先選圖預覽，建立車輛後再按「上傳照片」。"}
      </p>

      <Button
        type="button"
        disabled={disabled || !vehicleSaved || isUploading || !hasPending}
        onClick={handleUpload}
      >
        <Upload aria-hidden="true" className="size-4" />
        {isUploading ? "上傳中…" : "上傳圖片／重試"}
      </Button>

      {hasPending && (
        <p className="text-sm text-muted-foreground">
          尚有照片未確認上傳成功。離開或重新整理頁面會清除本次選取。
        </p>
      )}

      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}