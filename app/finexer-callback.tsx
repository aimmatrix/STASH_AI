import { Stack, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useURL } from 'expo-linking';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { finexerLabEnabled, finishFinexerLabCallback } from '../lib/banking/finexerLab';
// AuthSession normally consumes the callback. This handles cold-start callbacks
// using the original URL bytes, rather than rebuilding signed query parameters.
export default function FinexerCallback() {
 const router=useRouter(); const url=useURL(); const [message,setMessage]=useState('Verifying sandbox connection…'); const [busy,setBusy]=useState(true);
 useEffect(()=>{let active=true; (async()=>{try{if(!finexerLabEnabled)throw new Error('Finexer is not enabled in this build.');if(!url)throw new Error('Missing signed callback. Return to the test screen and reconnect.');await finishFinexerLabCallback(url);if(active){setMessage('Signed callback verified. Test accounts imported.');}}catch(e){if(active)setMessage(e instanceof Error?e.message:'Connection failed');}finally{if(active)setBusy(false);}})();return()=>{active=false;};},[url]);
 return <View style={{flex:1,backgroundColor:'#111827',padding:24,justifyContent:'center',gap:20}}><Stack.Screen options={{title:'Verify bank connection'}}/>{busy&&<ActivityIndicator/>}<Text style={{color:'#f9fafb',fontSize:18}}>{message}</Text><Pressable onPress={()=>router.replace('/finexer-test' as Href)} style={{padding:16}}><Text style={{color:'#6ee7b7'}}>Return to sandbox test</Text></Pressable></View>;
}
