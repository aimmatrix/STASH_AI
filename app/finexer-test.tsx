import { Stack, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { Disclosure } from '../components/ui/Disclosure';
import { finexerLabEnabled, finexerLabRequest, finishFinexerLabCallback, type LabStatus } from '../lib/banking/finexerLab';
const money = (value:number,currency:string) => new Intl.NumberFormat('en-GB',{style:'currency',currency:currency.toUpperCase()}).format(value);
export default function FinexerTest() {
  const router=useRouter();
  const [data,setData]=useState<LabStatus>();
  const [bank,setBank]=useState('sb_natwest');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const refresh=useCallback(async()=>setData(await finexerLabRequest<LabStatus>('/status')),[]);
  useEffect(()=>{if(finexerLabEnabled) refresh().catch(e=>setMessage(e.message));},[refresh]);
  const run=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);setMessage('');try{await action();await refresh();}catch(e){setMessage(e instanceof Error?e.message:'Test failed');}finally{setBusy(false);}};
  const connect=()=>run(async()=>{
    const start=await finexerLabRequest<{url:string}>('/connect',{provider:bank});
    const result=await WebBrowser.openAuthSessionAsync(start.url,'stashai://finexer-callback');
    if(result.type !== 'success'){setMessage('Connection cancelled. Your imported test data is unchanged.');return;}
    await finishFinexerLabCallback(result.url);router.replace('/finexer-test' as Href);setMessage('Signed callback verified. Test accounts imported.');
  });
  return <SafeAreaView style={styles.page}><Stack.Screen options={{title:'Finexer sandbox test',headerShown:true}}/><ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.heading}>Test UK bank linking</Text>
    <Text style={styles.copy}>Sandbox fixtures only. Access: accounts, balances and transactions for one day{data?.expiryDate ? ` (until ${data.expiryDate})` : ''}. Eight-year history requested. These balances stay in this local lab.</Text>
    {!finexerLabEnabled?<Text style={styles.error}>Local lab is disabled in this build.</Text>:<>
      <Text style={styles.copy}>Selected: {data?.providers.find(p=>p.id===bank)?.name || bank}</Text>
      <Disclosure title="Choose a test bank" summary="NatWest, Lloyds, American Express or Orion">
        {data?.providers.map(p=><Pressable key={p.id} accessibilityRole="radio" accessibilityState={{selected:p.id===bank}} disabled={busy} onPress={()=>setBank(p.id)} style={styles.row}><Text style={styles.copy}>{p.name}{p.id===bank?' ✓':''}</Text></Pressable>)}
      </Disclosure>
      <Pressable accessibilityRole="button" disabled={busy} onPress={data?connect:()=>run(refresh)} style={[styles.primary,busy&&{opacity:0.5}]}><Text style={styles.primaryText}>{busy?'Working…':data?`Connect ${data.providers.find(p=>p.id===bank)?.name || 'test bank'}`:'Load test banks'}</Text></Pressable>
      {busy&&<ActivityIndicator color="#34d399"/>}
      {!!message&&<Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}
      <Text style={styles.heading}>{data?.accounts.length || 0} imported test accounts</Text>
      {!data?.accounts.length&&<Text style={styles.copy}>Connect a bank or import the previously authorised sandbox fixtures below.</Text>}
      {data?.accounts.map(a=><View key={a.id} style={styles.card}><Text style={styles.title}>{a.name} · {a.class}</Text><Text style={styles.copy}>{a.provider} · {a.currency.toUpperCase()} · {a.masked?`••••${a.masked}`:'No account number'}</Text>
        {a.balances.map((b,i)=><Text key={i} style={styles.copy}>{b.type}: current {money(b.current,b.currency)} · available {money(b.available,b.currency)}</Text>)}
        <Text style={styles.copy}>Sync {a.sync.status} · {a.sync.synced_to}</Text>
        <Disclosure title={`${a.transactions.length} transactions`} summary="Booked and pending shown separately; no spending totals inferred">
          {a.transactions.length?a.transactions.map(t=><Text key={t.id} style={styles.copy}>{t.status} · {money(t.amount,t.currency)} · {t.description||t.id}</Text>):<Text style={styles.copy}>No transaction records returned.</Text>}
        </Disclosure>
        <Pressable disabled={busy} onPress={()=>run(async()=>{await finexerLabRequest('/sync',{account:a.id});setMessage('Sync completed.');})} style={styles.row}><Text style={styles.link}>Request account sync</Text></Pressable>
      </View>)}
      <Disclosure title="More test tools" summary="Reimport, refresh and revoke lab-created consents">
        <Pressable disabled={busy} style={styles.row} onPress={()=>run(async()=>{await finexerLabRequest('/import',{});setMessage('Existing fixtures imported.');})}><Text style={styles.link}>Import authorised sandbox fixtures</Text></Pressable>
        <Pressable disabled={busy} style={styles.row} onPress={()=>run(refresh)}><Text style={styles.link}>Refresh test results</Text></Pressable>
        {data?.pending.filter(p=>p.used).map(p=><Pressable key={p.consent} disabled={busy} style={styles.row} onPress={()=>run(async()=>{await finexerLabRequest('/revoke',{consent:p.consent});setMessage('Sandbox consent revoked.');})}><Text style={styles.error}>Revoke {p.provider} test consent</Text></Pressable>)}
      </Disclosure>
    </>}
  </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:'#111827'},content:{padding:20,gap:16,paddingBottom:48},heading:{fontSize:24,fontWeight:'700',color:'#f9fafb'},title:{fontSize:18,fontWeight:'600',color:'#f9fafb'},copy:{fontSize:15,lineHeight:23,color:'#d1d5db'},error:{fontSize:15,lineHeight:23,color:'#fbbf24'},primary:{minHeight:52,backgroundColor:'#34d399',borderRadius:12,padding:16,alignItems:'center'},primaryText:{color:'#111827',fontWeight:'700',fontSize:16},row:{minHeight:48,paddingVertical:12},link:{fontSize:15,color:'#6ee7b7'},card:{padding:16,borderRadius:12,borderWidth:1,borderColor:'#374151',gap:8}});
