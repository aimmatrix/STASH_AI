import BottomSheet, { BottomSheetModalProvider, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BlurView } from 'expo-blur';
import * as DocumentPicker from 'expo-document-picker';
import LottieView from 'lottie-react-native';
import { Lock, UploadCloud } from 'lucide-react-native';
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
import { getCurrentOffering, purchasePackage } from '../lib/subscription';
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

export function BankImportScreen() {
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const [isPro, setIsPro] = useState<boolean | null>(null);
    const [loadingPro, setLoadingPro] = useState(true);

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [analysisText, setAnalysisText] = useState('Finding subscriptions...');

    // Results state
    const [subscriptions, setSubscriptions] = useState<SubscriptionMatch[]>([]);
    const [suggestedBudget, setSuggestedBudget] = useState<BudgetLimits | null>(null);
    const reviewSheetRef = useRef<BottomSheet>(null);

    const animationTexts = [
        'Finding subscriptions...',
        'Categorizing coffee runs...',
        'Calculating averages...',
        'Finalizing your insights...'
    ];

    useEffect(() => {
        if (!user) return;
        async function checkProStatus() {
            setLoadingPro(true);
            const { data, error } = await supabase
                .from('profiles')
                .select('is_pro')
                .eq('id', user!.id)
                .single();
            if (!error && data) {
                setIsPro(data.is_pro);
            }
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

    const handleFileUpload = async () => {
        if (!isPro) {
            Alert.alert('Upgrade Required', 'Please upgrade to Stash Pro to use Bank Statement Analysis.');
            return;
        }

        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'application/pdf', 'text/plain'],
                copyToCacheDirectory: true,
            });

            if (result.canceled) return;
            const file = result.assets[0];

            setIsAnalyzing(true);

            // Read file content
            let fileContent = '';
            // A simple hack to read local files in React Native (fetch works for file:// uris usually)
            try {
                const response = await fetch(file.uri);
                fileContent = await response.text();
            } catch (err) {
                console.error("Failed to read file natively, trying alternative.", err);
                setIsAnalyzing(false);
                Alert.alert('Error', 'Could not read the selected file. Please make sure it is a valid CSV or text file.');
                return;
            }

            // Call Edge Function
            const { data, error } = await supabase.functions.invoke('analyze-bank-statement', {
                body: { file_text: fileContent }
            });

            if (error) {
                console.error('Edge Function Error:', error);
                Alert.alert('Analysis Failed', error.message || 'There was an error analyzing your statement.');
                setIsAnalyzing(false);
                return;
            }

            if (data?.analysis) {
                // Map the results
                const subs = (data.analysis.subscriptions || []).map((s: any) => ({
                    ...s,
                    keep: true
                }));
                setSubscriptions(subs);
                setSuggestedBudget(data.analysis.suggested_budget || null);

                // Open sheet
                reviewSheetRef.current?.expand();
            } else {
                Alert.alert('Analysis Empty', 'No data could be extracted from this document.');
            }

        } catch (error: any) {
            console.error('File Pick Error:', error);
            Alert.alert('Error', 'Failed to pick or process the document.');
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

                {/* Upload Area */}
                <View style={styles.uploadAreaWrapper}>
                    <Pressable
                        style={[styles.uploadArea, !isPro && styles.uploadAreaLocked]}
                        onPress={handleFileUpload}
                        disabled={!isPro || isAnalyzing}
                    >
                        {isAnalyzing ? (
                            <View style={styles.analyzingContainer}>
                                <LottieView
                                    autoPlay
                                    style={styles.lottieIcon}
                                    source={require('../assets/animations/piggy-bank.json')}
                                />
                                <Text style={styles.analyzingText}>{analysisText}</Text>
                            </View>
                        ) : (
                            <>
                                <UploadCloud color={isPro ? "#10B981" : "#666666"} size={48} strokeWidth={1.5} />
                                <Text style={[styles.uploadText, !isPro && styles.uploadTextLocked]}>
                                    Tap to Upload Bank Statement
                                </Text>
                                <Text style={styles.uploadSubtext}>CSV or PDF supported</Text>
                            </>
                        )}
                    </Pressable>

                    {/* Locked State Overlay */}
                    {!isPro && (
                        <View style={StyleSheet.absoluteFill} pointerEvents="none">
                            <BlurView intensity={80} tint="dark" style={styles.blurOverlay} />
                            <View style={styles.lockedContent}>
                                <Lock color="#FBBF24" size={32} />
                                <View style={styles.proBadge}>
                                    <Text style={styles.proBadgeText}>Stash Pro</Text>
                                </View>
                                <Text style={styles.lockedTitle}>Advanced Import</Text>
                                <Text style={styles.lockedSubtitle}>
                                    Upgrade to Import 3 Months of History & Auto-Detect Subscriptions
                                </Text>
                            </View>
                        </View>
                    )}
                </View>

                {!isPro && (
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
                        <Text style={styles.upgradeBtnText}>Upgrade to Pro</Text>
                    </Pressable>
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
});
