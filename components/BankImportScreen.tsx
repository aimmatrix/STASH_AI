import BottomSheet, { BottomSheetModalProvider, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BlurView } from 'expo-blur';
import * as DocumentPicker from 'expo-document-picker';
import LottieView from 'lottie-react-native';
import { AlertTriangle, FileText, Lightbulb, Lock, Plus, Trash2, UploadCloud } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    View
} from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import { formatMoney } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { getCurrentOffering, getSubscriptionStatus, purchasePackage } from '../lib/subscription';
import { supabase } from '../lib/supabase';

const screenWidth = Dimensions.get('window').width - 40;

interface SubscriptionMatch {
    name: string;
    amount: number;
    frequency: string;
    keep: boolean;
}

interface BudgetLimits {
    needs?: { total: number };
    wants?: { total: number };
    savings?: { total: number };
}

const MAX_FILES = 3;

export function BankImportScreen() {
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const [isPro, setIsPro] = useState<boolean | null>(null);
    const [loadingPro, setLoadingPro] = useState(true);

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [analysisText, setAnalysisText] = useState('Finding subscriptions...');

    // Multi-file state
    const [uploadedFiles, setUploadedFiles] = useState<{ name: string; uri: string }[]>([]);

    // Results state
    const [subscriptions, setSubscriptions] = useState<SubscriptionMatch[]>([]);
    const [suggestedBudget, setSuggestedBudget] = useState<BudgetLimits | null>(null);
    const [insights, setInsights] = useState<string[]>([]);
    const [warnings, setWarnings] = useState<string[]>([]);
    const reviewSheetRef = useRef<BottomSheet>(null);

    const animationTexts = [
        'Reading your statements...',
        'Finding subscriptions...',
        'Categorizing your spending...',
        'Calculating personalised budget...',
        'Generating insights...',
    ];

    useEffect(() => {
        if (!user) return;
        async function checkProStatus() {
            setLoadingPro(true);
            const { isPro } = await getSubscriptionStatus();
            setIsPro(isPro);
            setLoadingPro(false);
        }
        checkProStatus();
    }, [user]);

    // Cycling loading text
    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;
        if (isAnalyzing) {
            let i = 0;
            interval = setInterval(() => {
                i = (i + 1) % animationTexts.length;
                setAnalysisText(animationTexts[i]);
            }, 2500);
        }
        return () => clearInterval(interval);
    }, [isAnalyzing]);

    const handleAddFile = async () => {
        if (!isPro) {
            Alert.alert('Upgrade Required', 'Please upgrade to Stash Pro to use Bank Statement Analysis.');
            return;
        }
        if (uploadedFiles.length >= MAX_FILES) {
            Alert.alert('Maximum files reached', `You can upload up to ${MAX_FILES} statements at once.`);
            return;
        }

        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/plain', 'application/pdf', 'public.comma-separated-values-text', 'public.plain-text'],
                copyToCacheDirectory: true,
                multiple: false,
            });
            if (result.canceled) return;
            const file = result.assets[0];
            // Avoid duplicates
            if (uploadedFiles.some(f => f.name === file.name)) {
                Alert.alert('Already added', 'This file is already in your list.');
                return;
            }
            setUploadedFiles(prev => [...prev, { name: file.name, uri: file.uri }]);
        } catch (error: any) {
            Alert.alert('Error', 'Failed to pick the file.');
        }
    };

    const handleRemoveFile = (index: number) => {
        setUploadedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const handleAnalyse = async () => {
        if (!isPro) {
            Alert.alert('Upgrade Required', 'Please upgrade to Stash Pro to use Bank Statement Analysis.');
            return;
        }
        if (uploadedFiles.length === 0) {
            Alert.alert('No files', 'Please add at least one bank statement CSV.');
            return;
        }

        setIsAnalyzing(true);

        try {
            // Read all file contents
            const fileTexts: string[] = [];
            for (const file of uploadedFiles) {
                try {
                    const response = await fetch(file.uri);
                    const text = await response.text();
                    fileTexts.push(text);
                } catch (err) {
                    console.error(`Failed to read file ${file.name}:`, err);
                    Alert.alert('Error', `Could not read "${file.name}". Please ensure it is a valid CSV file.`);
                    setIsAnalyzing(false);
                    return;
                }
            }

            // Call Edge Function with multiple files
            const { data, error } = await supabase.functions.invoke('analyze-bank-statement', {
                body: { file_texts: fileTexts }
            });

            if (error) {
                console.error('Edge Function Error:', error);
                Alert.alert('Analysis Failed', error.message || 'There was an error analyzing your statements.');
                setIsAnalyzing(false);
                return;
            }

            if (data?.analysis) {
                const subs = (data.analysis.subscriptions || []).map((s: any) => ({
                    ...s,
                    keep: true
                }));
                setSubscriptions(subs);
                setSuggestedBudget(data.analysis.suggested_budget || null);
                setInsights(data.analysis.insights || []);
                setWarnings(data.analysis.warnings || []);
                reviewSheetRef.current?.expand();
            } else {
                Alert.alert('Analysis Empty', 'No data could be extracted from these documents.');
            }

        } catch (error: any) {
            console.error('Analysis Error:', error);
            Alert.alert('Error', 'Failed to analyse the statements.');
        } finally {
            setIsAnalyzing(false);
        }
    };

    const toggleSubscription = (index: number) => {
        setSubscriptions(prev => {
            const copy = [...prev];
            copy[index].keep = !copy[index].keep;
            return copy;
        });
    };

    const handleApplyToProfile = async () => {
        if (!user) return;

        try {
            // Keep only selected
            const selectedSubs = subscriptions.filter(s => s.keep);

            // 1. Upsert recurring payments
            if (selectedSubs.length > 0) {
                const nextMonthFirst = new Date();
                nextMonthFirst.setMonth(nextMonthFirst.getMonth() + 1, 1);
                const nextDueDate = nextMonthFirst.toISOString().split('T')[0];

                const paymentRows = selectedSubs.map(sub => ({
                    user_id: user.id,
                    name: sub.name,
                    amount: sub.amount,
                    frequency: sub.frequency || 'monthly',
                    next_due_date: nextDueDate,
                    source: 'ai_detected',
                }));

                const { error: insertError } = await supabase
                    .from('recurring_payments')
                    .upsert(paymentRows, { onConflict: 'user_id,name', ignoreDuplicates: true });

                if (insertError) {
                    console.error('Error upserting recurring_payments:', insertError);
                    throw insertError;
                }
            }

            // 2. Update AI-suggested 50/30/20 budget
            if (suggestedBudget) {
                const { error: budgetError } = await supabase
                    .from('profiles')
                    .update({ budget_limits: suggestedBudget })
                    .eq('id', user.id);

                if (budgetError) {
                    console.error('Error updating budget_limits:', budgetError);
                    throw budgetError;
                }
            }

            Alert.alert('Success', 'Profile updated with your imported data!');
            reviewSheetRef.current?.close();

        } catch (err: any) {
            Alert.alert('Error Saving', err.message || 'Could not save your preferences.');
        }
    };


    const chartData = {
        labels: ['Needs', 'Wants', 'Savings'],
        datasets: [
            {
                data: [
                    suggestedBudget?.needs?.total || 0,
                    suggestedBudget?.wants?.total || 0,
                    suggestedBudget?.savings?.total || 0,
                ]
            }
        ]
    };

    if (loadingPro) {
        return (
            <View style={styles.container}>
                <ActivityIndicator color="#10B981" />
            </View>
        );
    }

    return (
        <BottomSheetModalProvider>
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <Text style={styles.title}>Data Import</Text>
                    <Text style={styles.subtitle}>Upload CSV or PDF statements for AI categorization</Text>
                </View>

                {isPro ? (
                    /* ── Pro User: Multi-file upload UI ── */
                    <>
                        {/* Analysing overlay */}
                        {isAnalyzing ? (
                            <View style={styles.analyzingCard}>
                                <LottieView
                                    autoPlay
                                    style={styles.lottieIcon}
                                    source={require('../assets/animations/piggy-bank.json')}
                                />
                                <Text style={styles.analyzingText}>{analysisText}</Text>
                                <Text style={styles.analyzingSubtext}>
                                    This usually takes 10–20 seconds
                                </Text>
                            </View>
                        ) : (
                            <>
                                {/* File list */}
                                {uploadedFiles.length > 0 && (
                                    <View style={styles.fileList}>
                                        {uploadedFiles.map((file, idx) => (
                                            <View key={idx} style={styles.fileRow}>
                                                <FileText color="#10B981" size={20} />
                                                <Text style={styles.fileName} numberOfLines={1}>
                                                    {file.name}
                                                </Text>
                                                <Pressable
                                                    onPress={() => handleRemoveFile(idx)}
                                                    hitSlop={8}
                                                    style={styles.removeBtn}
                                                >
                                                    <Trash2 color="#EF4444" size={18} />
                                                </Pressable>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {/* Add Statement button */}
                                <Pressable
                                    style={[
                                        styles.addFileBtn,
                                        uploadedFiles.length >= MAX_FILES && styles.addFileBtnDisabled
                                    ]}
                                    onPress={handleAddFile}
                                    disabled={uploadedFiles.length >= MAX_FILES}
                                >
                                    <Plus
                                        color={uploadedFiles.length >= MAX_FILES ? '#555555' : '#10B981'}
                                        size={22}
                                    />
                                    <Text style={[
                                        styles.addFileBtnText,
                                        uploadedFiles.length >= MAX_FILES && styles.addFileBtnTextDisabled
                                    ]}>
                                        {uploadedFiles.length === 0
                                            ? 'Add Bank Statement (CSV)'
                                            : uploadedFiles.length >= MAX_FILES
                                                ? 'Maximum 3 statements reached'
                                                : `Add Another Statement (${uploadedFiles.length}/${MAX_FILES})`}
                                    </Text>
                                </Pressable>

                                <Text style={styles.uploadHint}>
                                    Upload up to 3 CSV bank statements. Atlas will detect recurring subscriptions and build a personalised budget.
                                </Text>

                                {/* Analyse button */}
                                {uploadedFiles.length > 0 && (
                                    <Pressable
                                        style={styles.analyseBtn}
                                        onPress={handleAnalyse}
                                    >
                                        <UploadCloud color="#000000" size={20} />
                                        <Text style={styles.analyseBtnText}>
                                            Analyse {uploadedFiles.length} Statement{uploadedFiles.length > 1 ? 's' : ''}
                                        </Text>
                                    </Pressable>
                                )}
                            </>
                        )}
                    </>
                ) : (
                    /* ── Free User: Locked state ── */
                    <>
                        <View style={styles.uploadAreaWrapper}>
                            <View style={styles.uploadArea}>
                                <UploadCloud color="#333333" size={48} strokeWidth={1.5} />
                                <Text style={styles.uploadTextLocked}>Upload Bank Statement</Text>
                                <Text style={styles.uploadSubtext}>CSV supported · up to 3 files</Text>
                            </View>
                            <View style={StyleSheet.absoluteFill} pointerEvents="none">
                                <BlurView intensity={80} tint="dark" style={styles.blurOverlay} />
                                <View style={styles.lockedContent}>
                                    <Lock color="#FBBF24" size={32} />
                                    <View style={styles.proBadge}>
                                        <Text style={styles.proBadgeText}>Stash Pro</Text>
                                    </View>
                                    <Text style={styles.lockedTitle}>Advanced Import</Text>
                                    <Text style={styles.lockedSubtitle}>
                                        Upgrade to import up to 3 statements, auto-detect subscriptions, and get a personalised AI budget.
                                    </Text>
                                </View>
                            </View>
                        </View>

                        <Pressable
                            style={styles.upgradeBtn}
                            onPress={async () => {
                                try {
                                    const offering = await getCurrentOffering();
                                    if (!offering) {
                                        Alert.alert('Not available', 'Purchases are not available right now. Please try again later.');
                                        return;
                                    }
                                    const pkg = offering.availablePackages[0];
                                    if (!pkg) {
                                        Alert.alert('Not available', 'No subscription packages found.');
                                        return;
                                    }
                                    const result = await purchasePackage(pkg);
                                    if (result.userCancelled) return;
                                    if (result.success && result.isPro) {
                                        setIsPro(true);
                                        Alert.alert('Welcome to Stash Pro! 🎉', 'Your premium features are now unlocked.');
                                    } else if (result.error) {
                                        Alert.alert('Purchase failed', result.error);
                                    }
                                } catch (e: any) {
                                    Alert.alert('Error', e.message || 'Something went wrong.');
                                }
                            }}
                        >
                            <Text style={styles.upgradeBtnText}>Upgrade to Stash Pro</Text>
                        </Pressable>
                    </>
                )}

            </ScrollView>

            {/* Review Analysis Sheet */}
            <BottomSheet
                ref={reviewSheetRef}
                index={-1}
                snapPoints={['90%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
            >
                <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
                    <Text style={styles.sheetTitle}>Review Analysis</Text>

                    {/* Subscriptions Section */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Found {subscriptions.length} Subscriptions</Text>
                        <Text style={styles.sectionSubtitle}>Toggle which ones to add to your tracked recurring payments</Text>

                        <View style={styles.subsList}>
                            {subscriptions.map((sub, idx) => (
                                <View key={idx} style={styles.subItem}>
                                    <View style={styles.subInfo}>
                                        <Text style={styles.subName}>{sub.name}</Text>
                                        <Text style={styles.subAmount}>{formatMoney(sub.amount, currencyCode)} / {sub.frequency}</Text>
                                    </View>
                                    <Switch
                                        value={sub.keep}
                                        onValueChange={() => toggleSubscription(idx)}
                                        trackColor={{ false: '#333333', true: '#10B981' }}
                                        thumbColor={sub.keep ? '#FFFFFF' : '#666666'}
                                    />
                                </View>
                            ))}
                        </View>
                    </View>

                    {/* Spend Comparison Graph */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Your Average Spending</Text>
                        <Text style={styles.sectionSubtitle}>Based on AI categorization using the 50/30/20 rule</Text>

                        {suggestedBudget && (
                            <View style={styles.chartContainer}>
                                <BarChart
                                    data={chartData}
                                    width={screenWidth}
                                    height={220}
                                    yAxisLabel={currencySymbol}
                                    yAxisSuffix=""
                                    chartConfig={{
                                        backgroundColor: '#1F2937',
                                        backgroundGradientFrom: '#1F2937',
                                        backgroundGradientTo: '#1F2937',
                                        decimalPlaces: 0,
                                        color: (opacity = 1) => `rgba(16, 185, 129, ${opacity})`,
                                        labelColor: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
                                        style: { borderRadius: 16 },
                                        barPercentage: 0.6,
                                    }}
                                    style={styles.chart}
                                />
                            </View>
                        )}
                    </View>

                    {/* Insights */}
                    {insights.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Personalised Insights</Text>
                            <Text style={styles.sectionSubtitle}>Based on your actual spending patterns</Text>
                            <View style={styles.insightsList}>
                                {insights.map((insight, idx) => (
                                    <View key={idx} style={styles.insightItem}>
                                        <Lightbulb color="#10B981" size={16} style={{ marginTop: 2 }} />
                                        <Text style={styles.insightText}>{insight}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Warnings */}
                    {warnings.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Spending Warnings</Text>
                            <Text style={styles.sectionSubtitle}>Areas where you could cut back</Text>
                            <View style={styles.insightsList}>
                                {warnings.map((warning, idx) => (
                                    <View key={idx} style={[styles.insightItem, styles.warningItem]}>
                                        <AlertTriangle color="#FBBF24" size={16} style={{ marginTop: 2 }} />
                                        <Text style={styles.warningText}>{warning}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Apply Button */}
                    <Pressable style={styles.applyBtn} onPress={handleApplyToProfile}>
                        <Text style={styles.applyBtnText}>Apply to Profile</Text>
                    </Pressable>

                </BottomSheetScrollView>
            </BottomSheet>
        </BottomSheetModalProvider>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    header: {
        marginBottom: 32,
        marginTop: Platform.OS === 'ios' ? 20 : 0,
    },
    title: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    uploadAreaWrapper: {
        borderRadius: 24,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: '#222222',
        borderStyle: 'dashed',
        backgroundColor: '#1F2937',
    },
    uploadArea: {
        padding: 40,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 300,
    },
    uploadAreaLocked: {
        opacity: 0.3,
    },
    uploadText: {
        marginTop: 16,
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    uploadTextLocked: {
        color: '#666666',
    },
    uploadSubtext: {
        marginTop: 8,
        fontSize: 14,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    blurOverlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockedContent: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    proBadge: {
        backgroundColor: 'rgba(251, 191, 36, 0.2)',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
        marginVertical: 12,
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.5)',
    },
    proBadgeText: {
        color: '#FBBF24',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    lockedTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    lockedSubtitle: {
        fontSize: 14,
        color: '#AAAAAA',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
    },
    analyzingContainer: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    lottieIcon: {
        width: 120,
        height: 120,
    },
    analyzingText: {
        marginTop: 16,
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    upgradeBtn: {
        backgroundColor: '#FBBF24',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 20,
    },
    upgradeBtnText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    sheetContent: {
        padding: 24,
        paddingBottom: 40,
    },
    sheetTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 24,
    },
    section: {
        marginBottom: 32,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    sectionSubtitle: {
        fontSize: 14,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },
    subsList: {
        gap: 12,
    },
    subItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1A1A1A',
        padding: 16,
        borderRadius: 12,
    },
    subInfo: {
        flex: 1,
    },
    subName: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
        textTransform: 'capitalize',
    },
    subAmount: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
    },
    chartContainer: {
        alignItems: 'center',
        marginTop: 16,
        paddingHorizontal: 0,
    },
    chart: {
        borderRadius: 16,
        marginLeft: -10,
    },
    applyBtn: {
        backgroundColor: '#10B981',
        padding: 18,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    applyBtnText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    // Multi-file upload styles
    analyzingCard: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#2D3748',
        minHeight: 240,
    },
    analyzingSubtext: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    fileList: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        overflow: 'hidden',
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    fileRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#2D3748',
        gap: 10,
    },
    fileName: {
        flex: 1,
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    removeBtn: {
        padding: 4,
    },
    addFileBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#10B981',
        borderStyle: 'dashed',
        borderRadius: 14,
        padding: 18,
        gap: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.05)',
    },
    addFileBtnDisabled: {
        borderColor: '#333333',
        backgroundColor: 'transparent',
    },
    addFileBtnText: {
        fontSize: 15,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    addFileBtnTextDisabled: {
        color: '#555555',
    },
    uploadHint: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 12,
        lineHeight: 19,
    },
    analyseBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#10B981',
        borderRadius: 14,
        padding: 18,
        marginTop: 16,
        gap: 10,
    },
    analyseBtnText: {
        fontSize: 16,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    // Insights / warnings
    insightsList: {
        gap: 10,
    },
    insightItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderRadius: 10,
        padding: 12,
        gap: 10,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
    },
    insightText: {
        flex: 1,
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    warningItem: {
        backgroundColor: 'rgba(251, 191, 36, 0.08)',
        borderColor: 'rgba(251, 191, 36, 0.2)',
    },
    warningText: {
        flex: 1,
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
});
