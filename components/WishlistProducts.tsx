// components/WishlistProducts.tsx
//
// Real listings inside the band the reality check says is reachable.
//
// ── What this component is allowed to render ─────────────────────────────────
//
// Only `RenderableProduct` (lib/wishlistProductGuard.ts), whose every field is
// rebuilt from a named eBay response field. There is no prop here a language
// model can reach: the guidance card above renders the model's prose, this
// renders eBay's facts, and the two never share a field. That separation is the
// point of the architecture, so keep it — do not add a "why it fits" line here
// by passing model text in.
//
// ── Point-in-time prices ─────────────────────────────────────────────────────
//
// eBay Partner Network terms treat a price as true only at the moment it was
// read, so `fetchedAt` is rendered next to the results rather than being an
// implementation detail. A caller that cannot show the timestamp should not
// show the prices.

import { Image, Linking, StyleSheet, View } from 'react-native';
import { ExternalLink, Tag } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { RenderableProduct, WishlistProductsStatus } from '../lib/wishlistProducts';
import { Analytics } from '../lib/analytics';

interface Props {
    status: WishlistProductsStatus;
    products: RenderableProduct[];
    fetchedAt: Date;
    minPrice: number;
    maxPrice: number;
    currencyCode: CurrencyCode;
}

export function WishlistProducts({
    status, products, fetchedAt, minPrice, maxPrice, currencyCode,
}: Props) {
    const { t } = useTranslation();

    // Both of these mean "we cannot honestly price anything for you here", and
    // the panel already shows the category guidance that replaces it. Rendering
    // an apology block as well would just be noise.
    if (status === 'unsupported_market' || status === 'unavailable') return null;

    // The honest empty case. We do NOT widen the band to fill this space — the
    // whole feature exists to tell the user the truth about what their money
    // reaches, and "nothing, at this price, today" is that truth.
    if (status === 'empty' || products.length === 0) {
        return (
            <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{t('wishlist_products_empty_title')}</Text>
                <Text style={styles.emptyBody}>
                    {t('wishlist_products_empty_body')
                        .replace('{min}', formatMoney(minPrice, currencyCode))
                        .replace('{max}', formatMoney(maxPrice, currencyCode))}
                </Text>
            </View>
        );
    }

    const timeLabel = fetchedAt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const anyAffiliate = products.some((p) => p.affiliate);

    return (
        <View style={styles.wrap}>
            <View style={styles.headRow}>
                <Tag color="#10B981" size={16} />
                <Text style={styles.title}>
                    {t('wishlist_products_title').replace('{max}', formatMoney(maxPrice, currencyCode))}
                </Text>
            </View>

            {products.map((product) => (
                <Pressable
                    key={product.itemId}
                    style={styles.row}
                    accessibilityRole="link"
                    accessibilityLabel={`${product.title}, ${formatMoney(product.priceValue, product.priceCurrency as CurrencyCode)}`}
                    onPress={() => {
                        Analytics.wishlistProductOpened({
                            affiliate: product.affiliate,
                            priceValue: product.priceValue,
                            currency: product.priceCurrency,
                        });
                        // Safe by construction: buyUrl passed isEbayUrl() in the
                        // guard, so this can only ever open an eBay page.
                        void Linking.openURL(product.buyUrl);
                    }}
                >
                    {product.imageUrl ? (
                        <Image source={{ uri: product.imageUrl }} style={styles.thumb} resizeMode="cover" />
                    ) : (
                        <View style={[styles.thumb, styles.thumbEmpty]} />
                    )}

                    <View style={styles.rowBody}>
                        <Text style={styles.rowTitle} numberOfLines={2}>{product.title}</Text>
                        <View style={styles.rowMeta}>
                            <Text style={styles.price}>
                                {formatMoney(product.priceValue, product.priceCurrency as CurrencyCode)}
                            </Text>
                            {!!product.condition && (
                                <Text style={styles.condition}>{product.condition}</Text>
                            )}
                        </View>
                    </View>

                    <ExternalLink color="#6B7280" size={16} />
                </Pressable>
            ))}

            {/* Point-in-time, per EPN terms — see the header. */}
            <Text style={styles.footnote}>
                {t('wishlist_products_checked_at').replace('{time}', timeLabel)}
            </Text>

            {/* Shown only when the links actually carry attribution, so the
                disclosure never claims a commercial relationship we don't have
                on this particular render. */}
            {anyAffiliate && (
                <Text style={styles.footnote}>{t('wishlist_products_affiliate_note')}</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        backgroundColor: '#0F172A',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1E293B',
        padding: 14,
        gap: 10,
        marginTop: 12,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { color: '#E2E8F0', fontSize: 14, fontWeight: '700', flex: 1 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: '#1E293B',
    },
    thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#1E293B' },
    thumbEmpty: { borderWidth: 1, borderColor: '#1E293B' },
    rowBody: { flex: 1, gap: 4 },
    rowTitle: { color: '#F1F5F9', fontSize: 13, fontWeight: '600', lineHeight: 18 },
    rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    price: { color: '#10B981', fontSize: 15, fontWeight: '700' },
    condition: { color: '#94A3B8', fontSize: 11 },
    footnote: { color: '#64748B', fontSize: 11, lineHeight: 15 },
    emptyCard: {
        backgroundColor: '#0F172A',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1E293B',
        padding: 14,
        gap: 6,
        marginTop: 12,
    },
    emptyTitle: { color: '#E2E8F0', fontSize: 14, fontWeight: '700' },
    emptyBody: { color: '#94A3B8', fontSize: 13, lineHeight: 19 },
});
