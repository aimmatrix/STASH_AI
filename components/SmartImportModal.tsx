import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import Papa from 'papaparse';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../lib/supabase'; // Adjust path as needed

export default function SmartImportModal() {
    const [isUploading, setIsUploading] = useState(false);

    const handleFileUpload = async () => {
        try {
            // 1. Open the phone's file picker (Restricted to CSVs)
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/comma-separated-values'],
                copyToCacheDirectory: true,
            });

            if (result.canceled) return;

            setIsUploading(true);
            const fileUri = result.assets[0].uri;

            // 2. Read the file contents as a raw string
            const fileString = await FileSystem.readAsStringAsync(fileUri);

            // 3. Parse the CSV into an array of objects
            Papa.parse(fileString, {
                header: true, // Assumes the first row is titles (Date, Description, Amount)
                skipEmptyLines: true,
                complete: async (parsedData: Papa.ParseResult<any>) => {
                    console.log("Parsed CSV Rows:", parsedData.data.length);

                    // 4. Send this raw data to our Supabase Edge Function (Gemini)
                    await processWithGemini(parsedData.data);
                },
                error: (error: any) => {
                    Alert.alert("Upload Failed", "Could not read the CSV file.");
                    setIsUploading(false);
                }
            });

        } catch (error) {
            console.error(error);
            setIsUploading(false);
        }
    };

    const processWithGemini = async (rawData: any) => {
        try {
            // Calls the Edge Function we just deployed
            const { data, error } = await supabase.functions.invoke('process-csv', {
                body: { rawCsvData: rawData },
            });

            setIsUploading(false);

            if (error) {
                Alert.alert("Error", "Atlas couldn't process this file right now.");
                console.error(error);
                return;
            }

            Alert.alert("Success!", `Atlas categorized ${data.count} transactions. They are waiting in your Review Queue!`);

            // Optional: Trigger a refresh of your UI here or navigate them to the Swipe Queue

        } catch (error) {
            setIsUploading(false);
            Alert.alert("Error", "Something went wrong.");
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Smart CSV Import</Text>
            <Text style={styles.subtitle}>Upload your bank statement and let Atlas magically clean, categorize, and organize your expenses.</Text>

            <TouchableOpacity
                style={styles.uploadButton}
                onPress={handleFileUpload}
                disabled={isUploading}
            >
                {isUploading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.uploadText}>📄 Choose CSV File</Text>
                )}
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { padding: 24, backgroundColor: '#0a0a0a', borderRadius: 16, margin: 16, borderWidth: 1, borderColor: '#1A1A1A' },
    title: { fontSize: 20, fontWeight: 'bold', color: '#ffffff', marginBottom: 8 },
    subtitle: { fontSize: 14, color: '#a3a3a3', marginBottom: 24, lineHeight: 20 },
    uploadButton: { backgroundColor: '#10B981', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
    uploadText: { color: '#000000', fontSize: 16, fontWeight: '700' },
});
