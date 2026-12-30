"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { VehiclePhotoUpload } from "@/components/vehicle-photo-upload";

type Props = {
  shopId: string;
  vehicleId: string;
};

export function VehiclePhotoEditor({
  shopId,
  vehicleId,
}: Props) {
  const [hasPendingPhotos, setHasPendingPhotos] = useState(false);

  return (
    <section
      aria-labelledby="vehicle-photo-editor-title"
      className="rounded-xl border bg-card p-6"
    >
      <h2
        id="vehicle-photo-editor-title"
        className="text-lg font-semibold"
      >
        照片
      </h2>

      <p className="mt-2 text-sm text-muted-foreground">
        照片獨立上傳。請先儲存其他資料，再選取並上傳照片。
      </p>

      <VehiclePhotoUpload
        shopId={shopId}
        vehicleId={vehicleId}
        vehicleSaved={true}
        disabled={false}
        onPendingChange={setHasPendingPhotos}
      />

      <div className="mt-4">
        <Button
          type="button"
          variant="outline"
          disabled={hasPendingPhotos}
          onClick={() => {
            window.location.assign(
              `/inventory/${vehicleId}#vehicle-photos`
            );
          }}
          className="min-h-11"
        >
          返回概況查看照片
        </Button>

        {hasPendingPhotos && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            請先完成上傳，或移除尚未上傳的選取照片。
          </p>
        )}
      </div>
    </section>
  );
}