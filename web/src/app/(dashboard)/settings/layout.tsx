import { Suspense, type ReactNode } from "react";
import { requireShopAccess } from "@/lib/shop-access";
import { SettingsTabs } from "@/components/settings-tabs";
import { LogoutButton } from "@/components/logout-button";

type Props = {
    children: ReactNode;
};

export default function SettingsLayout({ children }: Props) {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
                <Suspense
                    fallback={
                        <p className="text-sm text-muted-foreground">
                            載入設定中…
                        </p>
                    }
                >
                    <SettingsContent>{children}</SettingsContent>
                </Suspense>
            </div>
        </main>
    );
}

async function SettingsContent({ children }: Props) {
    const { membership } = await requireShopAccess();

    return (
        <>
            <header className="mb-6 flex items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">設定</h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        管理車行設定與帳號。
                    </p>
                </div>

                <div className="shrink-0">
                    <LogoutButton />
                </div>
            </header>

            {membership.role === "owner" && <SettingsTabs />}

            {children}
        </>
    );
}