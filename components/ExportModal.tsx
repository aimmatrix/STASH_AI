import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Download, X } from 'lucide-react-native';
import { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getSubscriptionStatus } from '../lib/subscription';

const RANGES = [
    { label: 'This Month', value: 'month' },
    { label: 'Last 3 Months', value: '3months' },
    { label: 'Last 6 Months', value: '6months' },
    { label: 'All Time', value: 'all' },
] as const;

type Range = typeof RANGES[number]['value'];

function getDateRange(range: Range): { from: string | null; to: string; label: string } {
    const now = new Date();
    const to = now.toISOString();

    if (range === 'month') {
        const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        return { from, to, label: now.toLocaleString('default', { month: 'long', year: 'numeric' }) };
    }
    if (range === '3months') {
        const from = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()).toISOString();
        return { from, to, label: 'Last 3 Months' };
    }
    if (range === '6months') {
        const from = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()).toISOString();
        return { from, to, label: 'Last 6 Months' };
    }
    return { from: null, to, label: 'All Time' };
}

function buildPdfHtml(rows: any[], currencySymbol: string, rangeLabel: string): string {
    const generatedOn = new Date().toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric',
    });

    // Summary totals
    let totalIn = 0;
    let totalOut = 0;
    rows.forEach(r => {
        const amt = Number(r.amount);
        if (amt > 0) totalIn += amt;
        else totalOut += Math.abs(amt);
    });
    const net = totalIn - totalOut;
    const netColor = net >= 0 ? '#10B981' : '#EF4444';

    const rowsHtml = rows.map(r => {
        const amt = Number(r.amount);
        const isIncome = amt >= 0;
        const amtStr = `${isIncome ? '+' : '-'}${currencySymbol}${Math.abs(amt).toFixed(2)}`;
        const color = isIncome ? '#10B981' : '#EF4444';
        const date = new Date(r.created_at).toLocaleDateString('en-GB');
        const merchant = (r.merchant || r.description || '—').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const category = (r.category || '—').replace(/</g, '&lt;');
        return `
      <tr>
        <td class="date-text">${date}</td>
        <td class="merchant-name">${merchant}</td>
        <td><span class="chip">${category}</span></td>
        <td style="color:${color};font-weight:700;text-align:right;white-space:nowrap">${amtStr}</td>
      </tr>`;
    }).join('');

    const savingsRate = totalIn > 0 ? Math.max(0, ((totalIn - totalOut) / totalIn) * 100) : 0;
    const savingsRateColor = savingsRate >= 20 ? '#10B981' : savingsRate >= 10 ? '#F59E0B' : '#EF4444';

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; background: #f0f2f5; color: #1a1a2e; }

  .page { max-width: 820px; margin: 0 auto; background: #fff; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }

  /* Header */
  .header { background: linear-gradient(135deg, #0d1117 0%, #1a2332 60%, #0f1f15 100%); padding: 44px 52px 36px; position: relative; overflow: hidden; }
  .header::before { content: ''; position: absolute; top: -60px; right: -60px; width: 220px; height: 220px; background: radial-gradient(circle, rgba(16,185,129,0.12) 0%, transparent 70%); border-radius: 50%; }
  .brand-row { display: flex; align-items: center; gap: 14px; margin-bottom: 28px; }
  .logo-circle { width: 52px; height: 52px; background: linear-gradient(135deg, #10B981, #059669); border-radius: 14px;
    display: flex; align-items: center; justify-content: center;
    font-size: 24px; font-weight: 900; color: #000; box-shadow: 0 4px 12px rgba(16,185,129,0.35); }
  .brand-name { font-size: 24px; font-weight: 800; color: #fff; letter-spacing: -0.5px; }
  .brand-sub { font-size: 11px; color: #10B981; font-weight: 700; letter-spacing: 2.5px; text-transform: uppercase; margin-top: 2px; }
  .header-divider { width: 40px; height: 3px; background: #10B981; border-radius: 2px; margin: 14px 0 12px; }
  .report-title { font-size: 30px; font-weight: 800; color: #fff; margin-bottom: 8px; letter-spacing: -0.5px; }
  .report-meta { font-size: 13px; color: #6B7280; display: flex; gap: 16px; align-items: center; }
  .meta-dot { width: 4px; height: 4px; background: #374151; border-radius: 50%; }

  /* Summary cards */
  .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; padding: 28px 52px; background: #f8fafc; border-bottom: 1px solid #e5e7eb; }
  .card { background: #fff; border-radius: 14px; padding: 18px 20px;
    border: 1px solid #e9ecf0; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
  .card-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; color: #9CA3AF; margin-bottom: 10px; font-weight: 700; }
  .card-value { font-size: 20px; font-weight: 800; line-height: 1; }
  .green { color: #10B981; }
  .red { color: #EF4444; }

  /* Table */
  .table-wrap { padding: 28px 52px 44px; }
  .table-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .table-title { font-size: 15px; font-weight: 700; color: #111827; }
  .table-count { font-size: 12px; color: #9CA3AF; background: #f3f4f6; padding: 4px 10px; border-radius: 20px; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  thead { }
  thead tr { border-bottom: 2px solid #10B981; }
  th { text-align: left; padding: 10px 12px; font-size: 10px; text-transform: uppercase;
    letter-spacing: 1px; color: #6B7280; font-weight: 700; }
  th:last-child { text-align: right; }
  td { padding: 11px 12px; border-bottom: 1px solid #f3f4f6; color: #374151; vertical-align: middle; }
  tbody tr:nth-child(even) td { background: #fafbfc; }
  tbody tr:last-child td { border-bottom: none; }
  .chip { background: #EFF6FF; color: #3B82F6; border-radius: 6px; padding: 3px 8px; font-size: 10px; font-weight: 700; white-space: nowrap; }
  .merchant-name { font-weight: 600; color: #111827; }
  .date-text { color: #6B7280; font-size: 12px; white-space: nowrap; }

  /* Footer */
  .footer { background: linear-gradient(135deg, #0d1117 0%, #1a2332 100%); padding: 22px 52px; display: flex; justify-content: space-between; align-items: center; }
  .footer-brand { font-size: 13px; color: #4B5563; }
  .footer-brand span { color: #10B981; font-weight: 700; }
  .footer-note { font-size: 11px; color: #374151; display: flex; align-items: center; gap: 6px; }
  .footer-dot { width: 3px; height: 3px; background: #374151; border-radius: 50%; }
</style>
</head>
<body>
<div class="page">
  <!-- Header -->
  <div class="header">
    <div class="brand-row">
      <div class="logo-circle">S</div>
      <div>
        <div class="brand-name">Stash AI</div>
        <div class="brand-sub">Financial Report</div>
      </div>
    </div>
    <div class="header-divider"></div>
    <div class="report-title">Transaction Statement</div>
    <div class="report-meta">
      <span>${rangeLabel}</span>
      <span class="meta-dot"></span>
      <span>Generated ${generatedOn}</span>
      <span class="meta-dot"></span>
      <span>${rows.length} transactions</span>
    </div>
  </div>

  <!-- Summary -->
  <div class="summary">
    <div class="card">
      <div class="card-label">Money In</div>
      <div class="card-value green">${currencySymbol}${totalIn.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
    </div>
    <div class="card">
      <div class="card-label">Money Out</div>
      <div class="card-value red">${currencySymbol}${totalOut.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
    </div>
    <div class="card">
      <div class="card-label">Net</div>
      <div class="card-value" style="color:${netColor}">${net >= 0 ? '+' : ''}${currencySymbol}${Math.abs(net).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
    </div>
    <div class="card">
      <div class="card-label">Savings Rate</div>
      <div class="card-value" style="color:${savingsRateColor}">${savingsRate.toFixed(1)}%</div>
    </div>
  </div>

  <!-- Table -->
  <div class="table-wrap">
    <div class="table-header">
      <div class="table-title">Transactions</div>
      <div class="table-count">${rows.length} records</div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Merchant / Description</th>
          <th>Category</th>
          <th style="text-align:right">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  </div>

  <!-- Footer -->
  <div class="footer">
    <div class="footer-brand">Exported by <span>Stash AI</span></div>
    <div class="footer-note">Confidential <span class="footer-dot"></span> Personal use only</div>
  </div>
</div>
</body>
</html>`;
}

interface ExportModalProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
}

export function ExportModal({ visible, onClose, currencySymbol }: ExportModalProps) {
    const { user } = useAuth();
    const [selectedRange, setSelectedRange] = useState<Range>('month');
    const [exporting, setExporting] = useState(false);

    const handleExport = async () => {
        if (!user) return;

        // Secondary guard — Pro feature only
        const { isPro } = await getSubscriptionStatus();
        if (!isPro) {
            Alert.alert('Pro Feature', 'PDF export is available on Stash AI Pro. Upgrade to unlock it.');
            return;
        }

        setExporting(true);

        try {
            const { from, to, label } = getDateRange(selectedRange);

            let query = supabase
                .from('transactions')
                .select('created_at, merchant, description, category, amount, type, notes')
                .eq('user_id', user.id)
                .neq('category', 'Initial Setup')
                .order('created_at', { ascending: false });

            if (from) query = query.gte('created_at', from).lte('created_at', to);

            const { data, error } = await query;

            if (error) throw new Error(error.message);
            if (!data || data.length === 0) {
                Alert.alert('No Transactions', 'No transactions found for the selected period.');
                return;
            }

            const html = buildPdfHtml(data, currencySymbol, label);

            // Generate PDF from HTML
            const { uri } = await Print.printToFileAsync({ html, base64: false });

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // Share the PDF file
            const canShare = await Sharing.isAvailableAsync();
            if (canShare) {
                await Sharing.shareAsync(uri, {
                    mimeType: 'application/pdf',
                    dialogTitle: `Stash AI — ${label}`,
                    UTI: 'com.adobe.pdf',
                });
            } else {
                Alert.alert('Sharing not available', 'Your device does not support file sharing.');
            }

            onClose();
        } catch (err: any) {
            if (__DEV__) console.log('[Export] Error:', err.message);
            Alert.alert('Export Failed', 'Something went wrong. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <Pressable style={styles.overlay} onPress={onClose}>
                <Pressable style={styles.sheet} onPress={() => {}}>
                    {/* Handle */}
                    <View style={styles.handle} />

                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.iconWrap}>
                            <Download size={20} color="#10B981" />
                        </View>
                        <Text style={styles.title}>Export Transactions</Text>
                        <Pressable onPress={onClose} hitSlop={12}>
                            <X size={20} color="#666" />
                        </Pressable>
                    </View>

                    <Text style={styles.subtitle}>
                        Choose a date range and we'll generate a branded PDF report you can save or share.
                    </Text>

                    {/* Range Selector */}
                    <View style={styles.rangeGrid}>
                        {RANGES.map(r => (
                            <Pressable
                                key={r.value}
                                style={[
                                    styles.rangeBtn,
                                    selectedRange === r.value && styles.rangeBtnActive,
                                ]}
                                onPress={() => setSelectedRange(r.value)}
                            >
                                <Text style={[
                                    styles.rangeBtnText,
                                    selectedRange === r.value && styles.rangeBtnTextActive,
                                ]}>
                                    {r.label}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    {/* Export Button */}
                    <Pressable
                        style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
                        onPress={handleExport}
                        disabled={exporting}
                    >
                        {exporting ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <>
                                <Download size={16} color="#000" />
                                <Text style={styles.exportBtnText}>Export as PDF</Text>
                            </>
                        )}
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
        paddingBottom: 40,
        borderWidth: 1,
        borderColor: '#222',
    },
    handle: {
        width: 36,
        height: 4,
        backgroundColor: '#333',
        borderRadius: 2,
        alignSelf: 'center',
        marginBottom: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    iconWrap: {
        backgroundColor: '#10B98115',
        padding: 8,
        borderRadius: 10,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        flex: 1,
    },
    subtitle: {
        fontSize: 13,
        color: '#666',
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
    },
    rangeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 28,
    },
    rangeBtn: {
        flex: 1,
        minWidth: '45%',
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#1A1A1A',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    rangeBtnActive: {
        backgroundColor: '#10B98120',
        borderColor: '#10B981',
    },
    rangeBtnText: {
        fontSize: 14,
        color: '#888',
        fontFamily: 'Inter_500Medium',
    },
    rangeBtnTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    exportBtn: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    exportBtnDisabled: {
        opacity: 0.5,
    },
    exportBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000',
        fontFamily: 'Inter_700Bold',
    },
});
