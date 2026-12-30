import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

type Props = {
    params: Promise<{ vehicleId: string }>;
    searchParams: Promise<{ page?: string | string[] }>;
};

export default function VehiclePhotosPage(props: Props) {
    return (
        <Suspense
            fallback={
                <p className="p-6 text-sm text-muted-foreground">
                    正在前往車輛照片…
                </p>
            }
        >
            <VehiclePhotosRedirect {...props} />
        </Suspense>
    );
}

async function VehiclePhotosRedirect({
    params,
    searchParams,
}: Props) {
    const { vehicleId } = await params;

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            vehicleId
        )
    ) {
        notFound();
    }

    const query = await searchParams;
    const requestedPage = Number(
        typeof query.page === "string" ? query.page : "1"
    );

    const page =
        Number.isSafeInteger(requestedPage) &&
            requestedPage >= 1 &&
            requestedPage <= 1000
            ? requestedPage
            : 1;

    return redirect(
        `/inventory/${vehicleId}?photoPage=${page}#vehicle-photos`
    );
}