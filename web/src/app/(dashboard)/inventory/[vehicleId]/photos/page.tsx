import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
    getVehiclePageAccess,
    requireShopAccess,
} from "@/lib/shop-access";

type Props = {
    params: Promise<{ vehicleId: string }>;
    searchParams: Promise<{ page?: string | string[] }>;
};

export default function VehiclePhotosPage({
    params,
    searchParams,
}: Props) {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
                <Link
                    href="/inventory"
                    className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
                >
                    ← 返回庫存管理
                </Link>

                <h1 className="mt-4 text-2xl font-bold">車輛詳情</h1>

                <Suspense
                    fallback={
                        <p className="mt-6 text-muted-foreground">載入照片中…</p>
                    }
                >
                    <VehiclePhotosContent
                        params={params}
                        searchParams={searchParams}
                    />
                </Suspense>
            </div>
        </main>
    );
}

async function VehiclePhotosContent({ params, searchParams }: Props) {
    const { supabase, shop } = await requireShopAccess();

    if ((await getVehiclePageAccess("photos")) === "none") {
        return (
            <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
                此帳號沒有查看照片的權限，請聯絡車行老闆。
            </p>
        );
    }

    const { vehicleId } = await params;

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            vehicleId
        )
    ) {
        notFound();
    }

    const canViewBasic =
        (await getVehiclePageAccess("basic")) !== "none";
    const canViewPricing =
        (await getVehiclePageAccess("pricing")) !== "none";
    const canViewCosts =
        (await getVehiclePageAccess("costs")) !== "none";

    const query = await searchParams;
    const requestedPage = Number(
        typeof query.page === "string" ? query.page : "1"
    );

    const page =
        Number.isSafeInteger(requestedPage) &&
            requestedPage > 0 &&
            requestedPage <= 1000
            ? requestedPage
            : 1;

    const pageSize = 20;
    const folder = `${shop.id}/${vehicleId}`;
    const storage = supabase.storage.from("vehicle-photos");

    // 多取一張，用來判斷是否還有下一頁
    const { data: files, error: listError } = await storage.list(folder, {
        limit: pageSize + 1,
        offset: (page - 1) * pageSize,
        sortBy: { column: "name", order: "asc" },
    });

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
        `/inventory/${vehicleId}/photos?page=${targetPage}`;

    const linkClass =
        "inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted";

    return (
        <section className="mt-6 rounded-xl border bg-card p-6">
            <nav
                aria-label="車輛分頁"
                className="mb-6 flex flex-wrap gap-2 border-b pb-4"
            >
                {canViewBasic && (
                    <Link
                        href={`/inventory/${vehicleId}`}
                        className={linkClass}
                    >
                        概況
                    </Link>
                )}
                {canViewCosts && (
                    <Link
                        href={`/inventory/${vehicleId}/costs`}
                        className={linkClass}
                    >
                        成本
                    </Link>
                )}
                {canViewPricing && (
                    <Link
                        href={`/inventory/${vehicleId}/pricing`}
                        className={linkClass}
                    >
                        售價
                    </Link>
                )}
                <span
                    aria-current="page"
                    className="inline-flex min-h-11 items-center rounded-lg bg-blue-50 px-4 text-sm font-medium text-blue-700"
                >
                    照片
                </span>
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">車輛照片</h2>
                <a href={pageHref(page)} className={linkClass}>
                    重新整理照片
                </a>
            </div>

            {visibleFiles.length === 0 ? (
                <p className="mt-6 text-muted-foreground">
                    此頁沒有可查看的照片。
                </p>
            ) : (
                <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {(photos ?? []).map((photo, index) => (
                        <li
                            key={photo.path ?? String(index)}
                            className="overflow-hidden rounded-lg border"
                        >
                            {photo.signedUrl && !photo.error ? (
                                <div className="relative aspect-[4/3] bg-muted">
                                    <Image
                                        src={photo.signedUrl}
                                        alt={`車輛照片 ${(page - 1) * pageSize + index + 1}`}
                                        fill
                                        unoptimized
                                        sizes="(max-width: 640px) 100vw, 33vw"
                                        className="object-contain"
                                    />
                                </div>
                            ) : (
                                <p className="p-6 text-sm text-muted-foreground">
                                    照片載入失敗，請重新整理。
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <nav
                aria-label="照片分頁"
                className="mt-6 flex flex-wrap items-center justify-between gap-3"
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
        </section>
    );
}