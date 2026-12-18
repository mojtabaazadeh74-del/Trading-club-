import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AccountGate } from '@/components/assistant/AccountGate';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
export const Route=createFileRoute('/reset-password')({head:()=>({meta:[{title:'بازیابی رمز عبور — تریدینگ کلاب'},{name:'description',content:'تعیین رمز عبور جدید برای حساب تریدینگ کلاب.'},{property:'og:title',content:'بازیابی حساب تریدینگ کلاب'},{property:'og:description',content:'تعیین رمز جدید برای دسترسی به گفت‌وگوها و ژورنال.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Reset});
function Reset(){const [password,setPassword]=useState('');const [notice,setNotice]=useState('');const [busy,setBusy]=useState(false);return <div className="mx-auto max-w-md px-4 py-10"><h1 className="mb-6 text-2xl font-bold text-primary">رمز عبور جدید</h1><AccountGate>{()=> <form className="space-y-4" onSubmit={async e=>{e.preventDefault();setBusy(true);try{const {error}=await supabase.auth.updateUser({password});setNotice(error?'رمز تغییر نکرد؛ پیوند بازیابی معتبر را باز کنید.':'رمز عبور تغییر کرد.');}finally{setBusy(false);}}}><Input aria-label="رمز عبور جدید" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)}/><Button disabled={busy} type="submit">ذخیره رمز جدید</Button><p role="status" className="text-sm text-caution">{notice}</p></form>}</AccountGate></div>;}
