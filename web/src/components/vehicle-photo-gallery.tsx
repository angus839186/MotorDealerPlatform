import "server-only";

import Image from "next/image";
import Link from "next/link";
import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import { VehiclePhotoDeleteButton } from "@/components/vehicle-photo-delete-button";
import { VehiclePhotoDeletionRecovery } from "@/components/vehicle-photo-deletion-recovery";

type Props = {
  vehicleId: string;
  searchParams: Promise<{
    photoPage?: string | string[];
  }>;
};

export async function VehiclePhotoGallery({
  vehicleId,
  searchParams,
}: Props) {
  const { supabase, shop } = await requireShopAccess();

  const photosAccess = await getVehiclePageAccess("photos");

  if (photosAccess === "none") {
    return null;
  }

  const query = await searchParams;
  const requestedPage = Number(
    typeof query.photoPage === "string"
      ? query.photoPage
      : "1"
  );

  const page =
    Number.isSafeInteger(requestedPage) &&
      requestedPage >= 1 &&
      requestedPage <= 1000
      ? requestedPage
      : 1;

  const pageSize = 20;
  const folder = `${shop.id}/${vehicleId}`;
  const storage = supabase.storage.from("vehicle-photos");

  const { data: files, error: listError } = await storage.list(
    folder,
    {
      limit: pageSize + 1,
      offset: (page - 1) * pageSize,
      sortBy: { column: "name", order: "asc" },
    }
  );

  if (listError) {
    throw new Error("無法讀取車輛照片，請稍後再試。");
  }

  const hasNextPage = (files?.length ?? 0) > pageSize;
  const visibleFiles = (files ?? []).slice(0, pageSize);

  const { data: photos, error: signError } =
    visibleFiles.length > 0
      ? await storage.createSignedUrls(
        visibleFiles.map((file) => `${folder}/${file.name}`),
        300
      )
      : { data: [], error: null };

  if (signError) {
    throw new Error("無法載入照片連結，請稍後再試。");
  }

  const pageHref = (targetPage: number) =>
    `/inventory/${vehicleId}?photoPage=${targetPage}#vehicle-photos`;

  const linkClass =
    "inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted";

  return (
    <section
      id="vehicle-photos"
      aria-labelledby="vehicle-photos-title"
      className="mt-8 scroll-mt-6 border-t pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="vehicle-photos-title"
          className="text-lg font-semibold"
        >
          照片
        </h2>

        <div className="flex flex-wrap gap-2">
          {photosAccess === "edit" && (
            <Link
              href={`/inventory/${vehicleId}/edit#photos-edit`}
              className={linkClass}
            >
              新增照片
            </Link>
          )}

          <a href={pageHref(page)} className={linkClass}>
            重新整理照片
          </a>
        </div>
      </div>
      {photosAccess === "edit" && (
        <VehiclePhotoDeletionRecovery vehicleId={vehicleId} />
      )}
      {visibleFiles.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          此頁沒有可查看的照片。
        </p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(photos ?? []).map((photo, index) => (
            <li
              key={photo.path ?? String(index)}
              className="overflow-hidden rounded-lg border"
            >
              {photo.signedUrl && !photo.error ? (
                <div className="relative aspect-[4/3] bg-muted">
                  <Image
                    src={photo.signedUrl}
                    alt={`車輛照片 ${(page - 1) * pageSize + index + 1
                      }`}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-contain"
                  />
                </div>
              ) : (
                <p className="p-6 text-sm text-muted-foreground">
                  照片載入失敗，請重新整理。
                </p>
              )}

              {photosAccess === "edit" &&
                visibleFiles[index] &&
                photo.path ===
                `${folder}/${visibleFiles[index].name}` && (
                  <VehiclePhotoDeleteButton
                    shopId={shop.id}
                    vehicleId={vehicleId}
                    fileName={visibleFiles[index].name}
                  />
                )}
            </li>
          ))}
        </ul>
      )}

      {(page > 1 || hasNextPage) && (
        <nav
          aria-label="照片分頁"
          className="mt-4 flex flex-wrap items-center justify-between gap-3"
        >
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={linkClass}>
              上一頁
            </Link>
          ) : (
            <span />
          )}

          <p className="text-sm text-muted-foreground">
            第 {page} 頁，每頁最多 {pageSize} 張
          </p>

          {hasNextPage ? (
            <Link href={pageHref(page + 1)} className={linkClass}>
              下一頁
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </section>
  );
}