'use strict';
const KEY='party-assist-v1';
const defaults={prep:'会場準備・必要物品を確認する。',reception:'本日のパーティーは{{booth}}で開催いたします。',opening:'本日はご参加いただきありがとうございます。\n男性{{male}}名、女性{{female}}名の皆様にご参加いただいております。\nお一人あたり{{talk_time}}、全{{rounds}}回のお話のお時間を設けております。',first:'それでは、お話をお楽しみください。',talkWarning:'まもなくお話のお時間が終了となります。',move:'お時間となりました。次のお相手の方のお席へご移動をお願いいたします。',memo:'ここで{{memo_time}}のメモタイムを設けさせていただきます。',resume:'それでは後半のお話のお時間となります。次のお席へご移動をお願いいたします。',vote:'お話のお時間が終了となりました。これより投票のお時間となります。',result:'お待たせいたしました。それでは結果発表へ移らせていただきます。',closing:'本日はご参加いただきありがとうございました。お帰りの際はスタッフの案内に従ってご退出ください。'};
const conditionalDefaults={if_break:'',if_late:'',if_parallel:'',if_seat_move:''};
const conditionalLabels={if_break:'人数差がある場合',if_late:'遅刻者がいる場合',if_parallel:'同時開催がある場合',if_seat_move:'席移動がある場合'};
const labels={prep:'準備',reception:'受付',opening:'開始・説明',first:'初回トーク',talkWarning:'トークタイム終了30秒前',move:'席移動',memo:'メモタイム',resume:'後半開始',vote:'投票',result:'結果発表',closing:'終了案内'};
const venues={yurakucho:{name:'有楽町ラウンジ',booths:['オレンジブース','青ブース']},resort:{name:'有楽町リゾートラウンジ',booths:['アラビアンタウン','シーサイドタウン']}};
const fresh=()=>({config:{venue:'yurakucho',format:'multiple',male:8,female:6,booth:'青ブース',eventHour:12,eventMinute:0,parallel:false,manual:false,rounds:8,talk:420,memo:120},scripts:{...defaults},singleScripts:{},stage:'prep',index:0,run:null,remaining:null,holdRemaining:null,finished:false,status:{},seats:{},blocked:[],friends:[],note:'',seatHistory:{},arrivalRests:{},memoSeatHistory:null,memoArrivalRests:[],femaleStatusEvents:{}});
let s=fresh(),storageError=false;try{const old=JSON.parse(localStorage.getItem(KEY));if(old)s={...s,...old,config:{...s.config,...old.config},scripts:{...defaults,...old.scripts}}}catch(e){storageError=true}
function sortFriendGroup(group){return [...group].sort((a,b)=>(a.endsWith('男')?0:1)-(b.endsWith('男')?0:1)||parseInt(a,10)-parseInt(b,10));}
s.friends=s.friends.map(sortFriendGroup);
// Normalize legacy durations outside the active timer.
function normalizeDuration(key,value){const n=Number(value);if(key==='memo'&&n===0)return 0;const min=key==='talk'?300:60,max=key==='talk'?900:300;return Math.max(min,Math.min(max,Math.round((Number.isFinite(n)?n:min)/30)*30));}
if(s.stage!=='timer'){for(const key of ['talk','memo'])s.config[key]=normalizeDuration(key,s.config[key]);}
if(!['single','multiple'].includes(s.config.format))s.config.format='multiple';
if(!Object.hasOwn(venues,s.config.venue))s.config.venue='yurakucho';
if(s.config.venue==='resort')s.config.booth=({'Aブース':'アラビアンタウン','Sブース':'シーサイドタウン'})[s.config.booth]||s.config.booth;
if(!venues[s.config.venue].booths.includes(s.config.booth))s.config.booth=s.config.venue==='yurakucho'?'青ブース':venues[s.config.venue].booths[0];
let noteEditing=false,tab='settings',kind='late',selected=[],destination=1,editFriend=-1,lock=null,lockPending=false;
const $=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),clamp=(v,a,b)=>Math.max(a,Math.min(b,Math.floor(Number(v)||0))),rounds=()=>s.config.manual?s.config.rounds:activeSeats(s.config,s.blocked).length,fmt=x=>`${Math.floor(x/60)}分${x%60?x%60+'秒':''}`,clock=x=>`${String(Math.floor(x/60)).padStart(2,'0')}:${String(x%60).padStart(2,'0')}`;
function durationPreset(n){return ({4:[600,120],5:[600,120],6:[540,120],7:[480,120],8:[420,120],9:[360,120],10:[330,120],11:[300,120],12:[300,120]})[n];}
function applyRoundTimes(){const preset=durationPreset(rounds());if(preset){[s.config.talk,s.config.memo]=preset;}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(s));storageError=false}catch(e){storageError=true}if($('storage'))$('storage').textContent=storageError?'端末に保存できません。ブラウザ設定を確認してください。':''}
const commonStages=['prep','reception','opening','timer','talkEnd'];
const commonScripts=['prep','reception','opening','first','talkWarning','move','memo','resume','talkEnd'];
Object.assign(labels,{talkEnd:'トークタイム終了・席移動',like:'いいねタイム',appeal:'アピールタイム',vote:'マッチング投票',contact:'連絡先送信'});
const workflows={multiple:{stages:[...commonStages,'like','result','closing'],scripts:[...commonScripts,'like','result','closing'],ready:true},single:{stages:[...commonStages,'appeal','vote','contact','result','closing'],scripts:[...commonScripts,'appeal','vote','contact','result','closing'],ready:true}};
const workflow=()=>workflows[s.config.format];
// Migrate old shared scripts once, preserving all existing text and legacy single edits.
if(s.scriptSchema!==2){
 const shared={...s.scripts};
 const talkEnd='お話のお時間が終了となりました。最初のお席へお戻りください。';
 s.scripts={...shared,talkEnd,like:shared.vote??defaults.vote};
 const legacy=Object.fromEntries(Object.entries(shared).filter(([k])=>k.startsWith('single_legacy_')).map(([k,v])=>[k.slice(14),v]));
 s.singleScripts={...shared,...legacy,...s.singleScripts,talkEnd,appeal:'これよりアピールタイムとなります。',vote:s.singleScripts?.vote??legacy.vote??shared.vote??defaults.vote};
 s.scriptSchema=2;
 if(s.stage==='vote'&&s.config.format==='multiple')s.stage='like';
}
// Restore first-talk scripts independently without overwriting saved text.
for(const store of [s.scripts,s.singleScripts]){if(!Object.hasOwn(store,'first'))store.first=defaults.first;if(!Object.hasOwn(store,'talkWarning'))store.talkWarning=defaults.talkWarning;}
for(const store of [s.scripts,s.singleScripts])for(const [k,v] of Object.entries(conditionalDefaults))if(!Object.hasOwn(store,k))store[k]=v;
if(!Object.hasOwn(s.singleScripts,'contact'))s.singleScripts.contact='';
// Default scripts v2.29: update only missing/unchanged legacy defaults.
const initialScriptsV229 = {
  "single": {
    "first": "それでは、これよりトークタイムに入ります！\nまずはみなさま一斉に画面の更新をお願いいたします。画面左上のMENUから再度、お相手の方をタップしていただくと、画面が更新されます。\n\nみなさまご準備はよろしいでしょうか？\n画面の操作などで不明な点、不安な点がある方はお声がけください。\n※巡回※\n\nまずは、今、同じお席にいる方が最初のトークタイムのお相手です！\n「こんにちは、◯番の◯◯です」と笑顔でお話を始めてください！\nそれではトークタイムスタートです！\nどうぞみなさま、お話をお楽しみください！",
    "talkWarning": "{{booth}}のみなさま、トークタイム終了30秒前となりました。プロフィール画面一番下のメモ欄をご活用いただき、お話をおまとめください。",
    "move": "※トークタイム終了時（タイマー切り替え時）※\n{{booth}}のみなさま、ご移動のお時間となりました。男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "memo": "{{booth}}のみなさま、トークタイム終了のお時間となりました。\nトークタイム終了となりますが、ここでメモを書くお時間を設けさせていただきます。男性の方はお席のご移動はせず、そのままお待ちください。\n\n{{booth}}のみなさま、トークタイムお疲れ様でした。これで約半分の方とのトークタイムが終了いたしました。\n後半に入る前に、ここで{{memo_time}}間のメモタイムを設けさせていただきますので、ご協力をおねがいいたします。\n\n今までお話しした方の印象を、あとで思い出しやすいよう、メモを書き込んでいただくお時間にしたいと思います。選択した異性の方のプロフィール画面を1番下までスクロールしていただくと、メモを書く場所がございます。\nあとで行う投票の際に、お相手の印象を思い出しやすくなるよう、お相手の印象やお話ししてみて感じたことをメモとして書き残していただければと思います。\nメモの内容はお相手の方やスタッフには見えませんのでご安心ください。\nメモを記入した後は、保存ボタンのタップを忘れずにお願いいたします。",
    "resume": "※メモタイム終了※\n{{booth}}のみなさま、ご協力ありがとうございました。これにてメモタイム終了となります。\nこれよりトークタイムの後半に移りますので、男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "opening": "{{event_time}}開催、{{booth}}のみなさま、大変お待たせいたしました！\n{{booth}}のご案内をさせていただきます、○○と申します。\nみなさまの素敵なご縁をお繋ぎできますよう、サポートさせていただきます！\n本日は最後まで、どうぞよろしくお願いいたします！\n\n本日のパーティーは、男性{{male}}名、女性{{female}}名を予定しております。\n\n{{if_break}}\n\n{{if_late}}\n\n{{if_parallel}}\n\n注意事項をご案内いたします。\nお相手のプロフィール画面のスクリーンショットならびに、パーティー中の直接の連絡先交換はご遠慮ください。連絡先の送信は、弊社のシステムを使用して行っていただきます。マッチングしたお相手とのみ、再会後に連絡先の交換が可能です。\nみなさまが安心してご参加いただけますよう、ご協力をお願いいたします。\n\n{{if_seat_move}}\n\nみなさま、お相手のプロフィール確認画面までお進みいただけておりますでしょうか？\nこれより、私がお席を巡回いたしますので、画面の操作などで不明な点、不安な点がある方はお声がけください。\n※ひと席ずつ巡回して確認する※\n\nみなさまご確認ができましたので、パーティーを進行させていただきます。\nお相手のプロフィール画面の一番下にはメモ欄がございます。お相手の印象を忘れてしまわないよう、メモはこまめにご活用ください。メモの内容はお相手の方やスタッフには一切表示されませんのでご安心ください。\n\n※iPad管理画面で進行状況「トークタイム」をタップ※\n\n※次へ※",
    "talkEnd": "※iPad管理画面で進行状況「アピールタイム」をタップ※\n{{booth}}のみなさま、トークタイム終了のお時間となりました。これで全てのトークタイムが終了となります。\nこれより先は男女別席で進行いたしますので、男性の方は、受付直後にご案内いたしました、お隣のお部屋、カウンターのお席にご移動をお願いいたします。お手荷物をまとめていただき、ご移動のご協力をお願いいたします。\n\n※巡回して全員移動したかを確認※\n\n※席移動が完了したら次へ※",
    "appeal": "{{booth}} のみなさま、トークタイムお疲れ様でした。また、男性の方はご移動のご協力ありがとうございました。\n\nこれより、中間投票のアピールタイムに移ります。みなさま、お席にご用意してあります、{{matching_format}}と書かれた説明書の【アピールタイム】をご覧ください。アナウンスを聞いていだだきながら、一緒に画面の操作をお願いいたします。\nまず、画面左上のMENUから、「パーティー進行状況」の「アピールタイム」をタップしてください。\nアピールタイムは最終投票の前に気になったお相手へ【いいね】を送ることによって、気になっていますという気持ちを伝えることが出来ます。\n\n只今のお時間は中間投票ですので、【いいね】を送る人数に制限はございません。\n「まだ決めきれないけど、もう少し話してみたいな」「せっかくのご縁なので、可能性を残しておきたい」\nそんなお気持ちからお相手のカードをタップして【いいね】を押してみてください。\n実は、マッチングした男女がいいねを送っていた確率は83.3%です！\n最初から相手を決めつけず、まずは可能性を広げてみることも大切です。\n\nアピールタイムの残り時間が2分を切りますと、画面右上にタイマーが表示されます。時間内にお相手を選択した後、画面下の「確認画面へ進む」をタップしていただき、「送信完了」までの2段階の手順を進めていただきますようお願いいたします。\nご不明な点がございましたらお気軽にお声掛けください。\n\n※巡回必須※\n※タイマー終了時に「済」になっていない方には個別にお声掛け。急かさない。※\n※全員が「済」になっていれば、タイマー関係なく「マッチング希望」に進む。※\n\n※iPad管理画面で進行状況「マッチング希望」をタップ※",
    "vote": "{{booth}}のみなさま、お待たせいたしました。ただいまより、先程のアピールタイムで送った【いいね】や、もらった【いいね】をご覧いただきます。\n画面左上のMENUから、「パーティー進行状況」の「マッチング希望タイム」をタップしてください。詳しくは、先程と同じ説明書をご覧ください。\n\n※全員が結果を見ているか確認※\n\nこちらの画面で、アピールタイムの結果も参考にしていただきながら、【マッチング希望】を第一希望から第◯希望までご選択ください。お相手のカードをタップした順に第一希望、第二希望と選択されます。\n\n①満席の時\n本日は大変多くの方にご参加いただきました。ぜひこのご機会を大切に、「もう一度お話ししてみたい」と感じた方がいらっしゃいましたら、ぜひ積極にマッチング希望をお送りください。\n\n②20代向け\nマッチングは、お付き合いを約束するものではなく、新しいご縁への第一歩です。\n「この人ともう一度お話ししてみたいな」「少し気になるな」\nそんなお気持ちがございましたら、ぜひ積極的にご投票ください。\n\n③30代向け\n一度のパーティーだけではわからない魅力も沢山あります。\n「もう少しお相手のことを知ってみたい」「もう一度お会いしてみたい」\nそう感じられた方がいらっしゃいましたら、ぜひご投票ください。\n\n④40代以上向け\nマッチングされた方は、この後お食事に行かれたり、ゆっくりお話をされる方も多くいらっしゃいます。\n「もう一度会いたい」\n「直接お話を続けてみたい」\nと感じられた方がいらっしゃいましたら。ぜひご投票ください。\n\n投票数が多いほどマッチングの確率が上がります！\nもう一度お話ししてみたいなと思った方をぜひご選択ください。\nご不明な点や気になる点がございましたらお気軽にお声がけください。\n\n※タイマー終了1分前を目安に次へ※",
    "contact": "送信完了までお進みいただいた方に連絡先送信システムについてご案内します。\nパーティ中の直接の連絡先交換はご遠慮いただいておりますので、こちらのシステムをご活用ください。\nパーティー終了までの間、気になった方へ連絡先をお送りすることができます。\n画面左上のMENUからパーティー進行状況の「連絡先送信タイム」をタップしていただき、お相手のカードをご選択ください。ご選択後、送信したい連絡先をお選びいただけます。\n「連絡先を送る」ボタンをタップしていただきますと、カードの色がグレーに切り替わります。\n連絡先の送信がお済の方は、結果発表まで「連絡先送信タイム」の画面のままお待ちください。\nまた、お相手からいただいた連絡先はパーティー終了後にIBJ Matchingのアプリ・メールにてご確認が可能でございます。\nアプリですと、マイページの「参加履歴」からご確認いただけます。\nお相手の受信設定やLINE設定によってはメールを受信できない、LINEの検索に出てこない、と言う事がございますので両方の送信をおすすめいたします。\nまた、「メールが受信できるようになっているか」「LINEのID検索機能がONになっているか」お客様ご自身で設定のご確認をお願いいたします。\nご縁の幅を広げるためにもぜひ、最後までご活用ください。\n\nでは、いよいよこのあと、画面上にて結果を発表いたしますので、もうしばらくお待ちください。\n\n※投票中は巡回必須※\n※管理画面で全員「済」になったか確認。※\n※タイマー終了時に「済」になっていない方には個別でお声掛け。急かさない。※\n※全員が「済」になったらADさんに結果が出たことを共有。※\n\n※次へ※",
    "result": "※iPad管理画面の進行状況「結果発表」をタップ※\n\n{{booth}}のみなさま、お待たせいたしました。これより結果をご覧いただきます！\n画面左上のMENUから、「結果発表」をタップしてください。\n\n※※マッチング3組以上の時※※\n本日はなんと◯組◯名の方がマッチング成立いたしました！\n\nマッチングが成立されたみなさま、おめでとうございます！この後、お席で再会していただけますので、ご案内までお待ちください。\n\nみなさま、結果はご覧いただけましたでしょうか？\n※巡回※\n\n※次へ※",
    "closing": "それでは、このあとの流れをご説明します。\nアナウンスが終了するまで、皆様必ずお席でお待ちください。\n\n本日のバーティーはまず初めに、男性、次に女性、最後にマッチングされた方の順番でお帰りのご案内をいたします。\nマッチングが成立された男性は、ご起立後、\nマッチングした女性のお席へご移動いただきますようお願いいたします。\n\nまた、間もなくパーティー画面は操作できなくなりますが、会場を出られる前に必ずブラウザ上からパーティー画面の削除をお願いいたします。\n\nそれでは、男性の皆様からお帰りのご案内をいたします。\n男性の皆様はナンバーブレートを外していただき、机の上にお戻しください。\nご準備のできた男性よりご移動またはご退席をお願いいたします！\n本日はIBJ Matchingにご参加いただき、ありがとうございました！\n\n※マッチングした方が再会できているか確認※\n\n※男性全員が移動・退席したことを確認※\n\nお待たせいたしました。\n続きまして、女性の皆様のご退出をご案内いたします。\nお忘れ物のないようお気を付けくださいませ。\n本日はご参加いただき、ありがとうございました！\n\n※マッチングしていない女性が全員退席したことを確認※\n\nマッチング成立された皆様、本日は誠におめでとうございます！\nご連絡先交換を行っていただきましたら、お二人でご退出をお願いいたします。\nお忘れ物がございませんようお気を付けくださいませ。\n本日はご来場いただき、誠にありがとうございました！"
  },
  "multiple": {
    "first": "それでは、これよりトークタイムに入ります！\nまずはみなさま一斉に画面の更新をお願いいたします。画面左上のMENUから再度、お相手の方をタップしていただくと、画面が更新されます。\n\nみなさまご準備はよろしいでしょうか？\n画面の操作などで不明な点、不安な点がある方はお声がけください。\n※巡回※\n\nまずは、今、同じお席にいる方が最初のトークタイムのお相手です！\n「こんにちは、◯番の◯◯です」と笑顔でお話を始めてください！\nそれではトークタイムスタートです！\nどうぞみなさま、お話をお楽しみください！",
    "talkWarning": "{{booth}}のみなさま、トークタイム終了30秒前となりました。プロフィール画面一番下のメモ欄をご活用いただき、お話をおまとめください。",
    "move": "※トークタイム終了時（タイマー切り替え時）※\n{{booth}}のみなさま、ご移動のお時間となりました。男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "memo": "{{booth}}のみなさま、トークタイム終了のお時間となりました。\nトークタイム終了となりますが、ここでメモを書くお時間を設けさせていただきます。男性の方はお席のご移動はせず、そのままお待ちください。\n\n{{booth}}のみなさま、トークタイムお疲れ様でした。これで約半分の方とのトークタイムが終了いたしました。\n後半に入る前に、ここで{{memo_time}}間のメモタイムを設けさせていただきますので、ご協力をおねがいいたします。\n\n今までお話しした方の印象を、あとで思い出しやすいよう、メモを書き込んでいただくお時間にしたいと思います。選択した異性の方のプロフィール画面を1番下までスクロールしていただくと、メモを書く場所がございます。\nあとで行う投票の際に、お相手の印象を思い出しやすくなるよう、お相手の印象やお話ししてみて感じたことをメモとして書き残していただければと思います。\nメモの内容はお相手の方やスタッフには見えませんのでご安心ください。\nメモを記入した後は、保存ボタンのタップを忘れずにお願いいたします。",
    "resume": "※メモタイム終了※\n{{booth}}のみなさま、ご協力ありがとうございました。これにてメモタイム終了となります。\nこれよりトークタイムの後半に移りますので、男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "opening": "{{event_time}}開催、{{booth}}のみなさま、大変お待たせいたしました！\n{{booth}}のご案内をさせていただきます、◯◯と申します。\nみなさまの素敵なご縁をお繋ぎできますよう、サポートさせていただきます！\n本日は最後まで、どうぞよろしくお願いいたします！\n\n本日のパーティーは、男性{{male}}名、女性{{female}}名を予定しております。\n今回は{{matching_format}}形式のパーティーです。\nマッチングした方とは、パーティー終了後に、IBJ Matchingのアプリ内で専用のチャットルームが開設されます。そのため、お席での再会はございませんこと、予めご了承ください。\n\n{{if_break}}\n\n{{if_late}}\n\n{{if_parallel}}\n\n注意事項をご案内いたします。\nお相手のプロフィール画面のスクリーンショットならびに、パーティー中の直接の連絡先交換はご遠慮いただきますようお願いいたします。マッチングされたお相手とも、IBJ Matchingアプリ内のチャット機能にてやり取りを行っていただきます。みなさまが安心してご参加いただけますよう、ご協力をお願いいたします。\n\n{{if_seat_move}}\n\nみなさま、お相手のプロフィール確認画面までお進みいただけておりますでしょうか？\nこれより、私がお席を巡回いたしますので、画面の操作などで不明な点、不安な点がある方はお声がけください。\n※ひと席ずつ巡回して確認する※\n\nみなさまご確認ができましたので、パーティーを進行させていただきます。\nお相手のプロフィール画面の一番下にはメモ欄がございます。お相手の印象を忘れてしまわないよう、メモはこまめにご活用ください。メモの内容はお相手の方やスタッフには一切表示されませんのでご安心ください。\n\n※iPad管理画面で進行状況「トークタイム」をタップ※\n\n※次へ※",
    "talkEnd": "※iPad管理画面で進行状況「いいねタイム」をタップ※\n{{booth}}のみなさま、トークタイム終了のお時間となりました。これで全てのトークタイムが終了となります。\n男性の方は、最初のトークタイムでお座りになっていたお席にご移動をお願いいたします。\n※巡回して全員移動したかを確認※\n\n※次へ※",
    "like": "{{booth}}のみなさま、トークタイムお疲れ様でした！\nまた男性の皆様、ご移動のご協力誠にありがとうございました。\nこれより、投票のお時間に移ります。投票のお時間はこちらのみとなります。\n\nそれでは皆さま、お席に用意してある、{{matching_format}}と書かれた説明書の【いいねタイム】をご覧ください。アナウンスを聞いていただきなから、一緒にご操作をよろしくお願いいたします。\nまず、画面左上のMENUからパーティー進行状況の「いいねタイム」をタップしてください。\n【いいねタイム】は気になったお相手へ【いいね】を送ることによって気になっていますという気持ちを伝えることが出来るお時間です。【いいね】を送る人数の制限はございません！\nこちらのお時間でお互いにいいねを送りあっているとマッチングが成立となります！\nこの後、お席での再会はございませんのでご注意ください。\nマッチングされた方とは、パーティー終了後にIBJ Matchingアプリ内のチャット機能にてメッセージのやり取りが可能となります。\n少しでも気になると思った方のカードをタップして【いいね】を選択ください。\nお話されて好印象に感じた方・またお話したいと感じた方・ぜひ別日でもお会いできる時間を作りたいと感じた方などプラスな印象の方へ、まずは投票のご協力をお願いいたします。\n\nいいねタイムの残り時間が2分を切りますと、画面右上にタイマーが表示されます。時間内にお相手を選択した後、画面下の「確認画面へ進む」をタップしていただき、「送信完了」までの2段階の手順を進めていただきますようお願いいたします。\n\n※投票中は巡回必須※\n※タイマー終了時に「済」になっていない方には個別にお声掛け。急かさない。※\n\n※タイマー終了2分前を目安に※\n皆様に再度ご案内いたします。\n今回は{{matching_format}}形式のパーティーです。\nこちらのお時間でお互いにいいねを送りあっているとマッチングが成立となります！\nこの後、お席での再会はございませんのでご注意ください。\nマッチングされた方とは、パーティー終了から1ヶ月間、INJ Matchingアプリ内のチャット機能にてメッセージのやり取りが可能となります。\nアプリ下部のバー、右から2番目にございます「チャット」をタップしていただきますと、マッチングした方とのチャットルームを、パーティー終了後からご利用いただけます。\nまた、パーティー中の直接の連絡先交換はご遠慮ください。\nマッチングしたお相手ともアプリ上のチャットルームにてやり取りをしていただきますよう、ご協力をお願いいたします。\n\nご不明な点がございましたら、お気軽にお声がけください。\n\n※投票中は巡回必須※\n※タイマー終了時に「済」になっていない方には個別にお声掛け。急かさない。※\n※全員が「済」になったらADさんに結果が出たことを共有。※\n\n※次へ※",
    "result": "※iPad管理画面の進行状況「結果発表」をタップ※\n\n{{booth}}のみなさま、お待たせいたしました。これより、結果をご覧いただきます。\n画面左上のMENUから、「結果発表」をタップしてください。\n\nマッチングが成立されたみなさま、おめでとうございます。\n本日お席での再会はございませんが、マッチングされた方とは、パーティー終了から1ヶ月間、IBJ Matchingアプリ内のチャット機能にてメッセージのやり取りが可能となります。ぜひご活用くださいませ！\n\nみなさま、結果はご覧いただけましたでしょうか？\n※巡回※\n\n※次へ※",
    "closing": "それでは、このあとの流れをご説明します。\nアナウンスが終了するまで、みなさま必ずお席でお待ちください。\n本日のパーティーはまず初めに、男性、次に女性、の順番でご案内いたします。案内があるまではお席に座ったままでお待ちください。\nまた、間もなくパーティー画面は操作できなくなりますが、会場を出られる前に必ずブラウザ上からバーティー面の削除をお願いいたします。\n\nそれでは、まずは男性の皆様からお帰りのご案内をいたします。\n男性の皆様はナンバーブレートを外していただき、机の上にお戻しください。\n\nご準備のできた男性よりご退席をお願いいたします！\n本日はIBJ Matchingにご参加いただきありがとうございました！\n\n※男性が全員退席したことを確認※\n\nお待たせいたしました。\n続きまして、女性のみなさまのご退席をご案内いたします。\nお忘れ物がないようお気を付けくださいませ。\n本日はご参加いただき誠にありがとうございました！"
  },
  "conditional": {
    "if_break": "⚠️人数差あり⚠️\n人数差の関係上、{{majority_gender}}の方は休憩のお時間がございますこと、予めご了承ください。",
    "if_late": "⚠️遅刻者あり⚠️\n現在、まだ会場に到着されていない方が{{late_count}}名いらっしゃいます。\nご到着次第ご案内させていただきますが、到着されるお時間によっては、全員の方とお顔合わせができない場合や、休憩のお時間が発生するがございます。予めご了承ください。",
    "if_parallel": "⚠️同時開催あり⚠️\nまた、本日はお隣のブースでもパーティーを開催しております。こちらのパーティーでは、「{{booth}}のみなさま」とアナウンスさせていただきます。お隣のパーティーのアナウンスで動いてしまわないようご注意ください。",
    "if_seat_move": "⚠️席移動あり⚠️\nそれでは、トークタイム開始前にお席の調整をさせていただきます。恐れ入りますが、お声がけさせていただいたお客様はお席のご移動にご協力をお願いいたします。\n\n※座席調整を行う※\n\nただいま、{{seat_moves}}ご案内いたしました。番号の順番にずれが生じておりますので、お話をされる際は、必ずお相手様の番号とお名前をご確認の上、スタートしていただきますようお願いいたします。"
  }
};
const oldScriptValues={...defaults,...conditionalDefaults,talkEnd:'お話のお時間が終了となりました。最初のお席へお戻りください。',like:defaults.vote,appeal:'これよりアピールタイムとなります。',contact:''};
if(!(s.initialScriptVersion>=229)){
 for(const [format,store] of [['single',s.singleScripts],['multiple',s.scripts]]){
  for(const [key,value] of Object.entries({...initialScriptsV229[format],...initialScriptsV229.conditional})){
   if(!Object.hasOwn(store,key)||store[key]===oldScriptValues[key])store[key]=value;
  }
 }
 s.initialScriptVersion=229;
}
// v2.30 proofreading: replace only the exact previously supplied initial text.
const initialScriptsV230 = {
  "single": {
    "first": "それでは、これよりトークタイムに入ります！\nまずはみなさま一斉に画面の更新をお願いいたします。画面左上のMENUから再度、お相手の方をタップしていただくと、画面が更新されます。\n\nみなさまご準備はよろしいでしょうか？\n画面の操作などで不明な点、不安な点がある方はお声がけください。\n※巡回※\n\nまずは、今、同じお席にいる方が最初のトークタイムのお相手です！\n「こんにちは、◯番の◯◯です」と笑顔でお話を始めてください！\nそれではトークタイムスタートです！\nどうぞみなさま、お話をお楽しみください！",
    "talkWarning": "{{booth}}のみなさま、トークタイム終了30秒前となりました。プロフィール画面の一番下にあるメモ欄をご活用いただき、お話をおまとめください。",
    "move": "※トークタイム終了時（タイマー切り替え時）※\n{{booth}}のみなさま、ご移動のお時間となりました。男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "memo": "{{booth}}のみなさま、トークタイム終了のお時間となりました。\nトークタイム終了となりますが、ここでメモを書くお時間を設けさせていただきます。男性の方はお席のご移動はせず、そのままお待ちください。\n\n{{booth}}のみなさま、トークタイムお疲れ様でした。これで約半分の方とのトークタイムが終了いたしました。\n後半に入る前に、ここで{{memo_time}}間のメモタイムを設けさせていただきますので、ご協力をお願いいたします。\n\n今までお話しした方の印象を、あとで思い出しやすいよう、メモを書き込んでいただくお時間にしたいと思います。選択した異性の方のプロフィール画面を一番下までスクロールしていただくと、メモ欄がございます。\nあとで行う投票の際に思い出しやすくなるよう、お相手の印象やお話ししてみて感じたことをメモとして書き残していただければと思います。\nメモの内容はお相手の方やスタッフには見えませんのでご安心ください。\nメモを記入した後は、保存ボタンのタップを忘れずにお願いいたします。",
    "resume": "※メモタイム終了※\n{{booth}}のみなさま、ご協力ありがとうございました。これにてメモタイム終了となります。\nこれよりトークタイムの後半に移りますので、男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "opening": "{{event_time}}開催、{{booth}}のみなさま、大変お待たせいたしました！\n{{booth}}のご案内をさせていただきます、◯◯と申します。\nみなさまの素敵なご縁をおつなぎできるよう、サポートさせていただきます！\n本日は最後まで、どうぞよろしくお願いいたします！\n\n本日のパーティーは、男性{{male}}名、女性{{female}}名を予定しております。\n\n{{if_break}}\n\n{{if_late}}\n\n{{if_parallel}}\n\n注意事項をご案内いたします。\nお相手のプロフィール画面のスクリーンショットならびに、パーティー中の直接の連絡先交換はご遠慮ください。連絡先の送信は、弊社のシステムを使用して行っていただきます。マッチングしたお相手とのみ、再会後に連絡先の交換が可能です。\nみなさまが安心してご参加いただけますよう、ご協力をお願いいたします。\n\n{{if_seat_move}}\n\nみなさま、お相手のプロフィール確認画面までお進みいただけましたでしょうか？\nこれより、私がお席を巡回いたしますので、画面の操作などで不明な点、不安な点がある方はお声がけください。\n※一席ずつ巡回して確認する※\n\nみなさまの画面が確認できましたので、パーティーを進行させていただきます。\nお相手のプロフィール画面の一番下にはメモ欄がございます。お相手の印象を忘れてしまわないよう、メモはこまめにご活用ください。メモの内容はお相手の方やスタッフには一切表示されませんのでご安心ください。\n\n※iPad管理画面で進行状況「トークタイム」をタップ※\n\n※次へ※",
    "talkEnd": "※iPad管理画面で進行状況「アピールタイム」をタップ※\n{{booth}}のみなさま、トークタイム終了のお時間となりました。これですべてのトークタイムが終了となります。\nこれより先は男女別席で進行いたしますので、男性の方は、受付直後にご案内いたしました、お隣のお部屋、カウンターのお席にご移動をお願いいたします。お手荷物をまとめていただき、ご移動のご協力をお願いいたします。\n\n※巡回して全員移動したかを確認※\n\n※席移動が完了したら次へ※",
    "appeal": "{{booth}}のみなさま、トークタイムお疲れ様でした。また、男性の方はご移動のご協力ありがとうございました。\n\nこれより、中間投票のアピールタイムに移ります。みなさま、お席にご用意しております{{matching_format}}と書かれた説明書の【アピールタイム】をご覧ください。アナウンスを聞いていただきながら、一緒に画面の操作をお願いいたします。\nまず、画面左上のMENUから、「パーティー進行状況」の「アピールタイム」をタップしてください。\nアピールタイムは最終投票の前に気になるお相手へ【いいね】を送り、その気持ちを伝えることができるお時間です。\n\nただいまのお時間は中間投票ですので、【いいね】を送る人数に制限はございません。\n「まだ決めきれないけど、もう少し話してみたいな」「せっかくのご縁なので、可能性を残しておきたい」\nそんなお気持ちからお相手のカードをタップして【いいね】を押してみてください。\n実は、マッチングした男女が【いいね】を送っていた確率は83.3%です！\n最初から相手を決めつけず、まずは可能性を広げてみることも大切です。\n\nアピールタイムの残り時間が2分を切りますと、画面右上にタイマーが表示されます。時間内にお相手を選択した後、画面下の「確認画面へ進む」をタップしていただき、「送信完了」までの2段階の手順を進めていただきますようお願いいたします。\nご不明な点がございましたら、お気軽にお声がけください。\n\n※巡回必須※\n※タイマー終了時に「済」になっていない方には個別にお声がけ。急かさない※\n※全員が「済」になっていれば、タイマー関係なく「マッチング希望」に進む※\n\n※iPad管理画面で進行状況「マッチング希望」をタップ※",
    "vote": "{{booth}}のみなさま、お待たせいたしました。ただいまより、先ほどのアピールタイムで送った【いいね】や、もらった【いいね】をご覧いただきます。\n画面左上のMENUから、「パーティー進行状況」の「マッチング希望タイム」をタップしてください。詳しくは、先ほどと同じ説明書をご覧ください。\n\n※全員が結果を見ているか確認※\n\nこちらの画面で、アピールタイムの結果も参考にしていただきながら、【マッチング希望】を第一希望から第◯希望までご選択ください。お相手のカードをタップした順に第一希望、第二希望と選択されます。\n\n①満席の時\n本日は大変多くの方にご参加いただきました。この機会を大切に、「もう一度お話ししてみたい」と感じた方がいらっしゃいましたら、ぜひ積極的にマッチング希望をお送りください。\n\n②20代向け\nマッチングは、お付き合いを約束するものではなく、新しいご縁への第一歩です。\n「この人ともう一度お話ししてみたいな」「少し気になるな」\nそんなお気持ちがございましたら、ぜひ積極的にご投票ください。\n\n③30代向け\n一度のパーティーだけではわからない魅力もたくさんあります。\n「もう少しお相手のことを知ってみたい」「もう一度お会いしてみたい」\nそう感じられた方がいらっしゃいましたら、ぜひご投票ください。\n\n④40代以上向け\nマッチングした方は、この後お食事に行かれたり、ゆっくりお話をされる方も多くいらっしゃいます。\n「もう一度会いたい」\n「直接お話を続けてみたい」\nと感じられた方がいらっしゃいましたら、ぜひご投票ください。\n\n投票数が多いほどマッチングの確率が上がります！\nもう一度お話ししてみたいなと思った方をぜひご選択ください。\nご不明な点や気になる点がございましたら、お気軽にお声がけください。\n\n※タイマー終了1分前を目安に次へ※",
    "contact": "送信完了までお進みいただいた方に連絡先送信システムについてご案内します。\nパーティー中の直接の連絡先交換はご遠慮いただいておりますので、こちらのシステムをご活用ください。\nパーティー終了までの間、気になった方へ連絡先をお送りすることができます。\n画面左上のMENUからパーティー進行状況の「連絡先送信タイム」をタップしていただき、お相手のカードをご選択ください。ご選択後、送信したい連絡先をお選びいただけます。\n「連絡先を送る」ボタンをタップしていただきますと、カードの色がグレーに切り替わります。\n連絡先の送信がお済みの方は、結果発表まで「連絡先送信タイム」の画面のままお待ちください。\nまた、お相手からいただいた連絡先はパーティー終了後にIBJ Matchingアプリ・メールにてご確認いただけます。\nアプリですと、マイページの「参加履歴」からご確認いただけます。\nお相手の受信設定やLINE設定によってはメールを受信できない、LINEの検索に出てこないということがございますので、両方の送信をおすすめいたします。\nまた、「メールが受信できるようになっているか」「LINEのID検索機能がONになっているか」お客さまご自身で設定のご確認をお願いいたします。\nご縁の幅を広げるためにもぜひ、最後までご活用ください。\n\nでは、いよいよこのあと、画面上にて結果を発表いたしますので、もうしばらくお待ちください。\n\n※投票中は巡回必須※\n※管理画面で全員「済」になったか確認※\n※タイマー終了時に「済」になっていない方には個別にお声がけ。急かさない※\n※全員が「済」になったらADさんに結果が出たことを共有※\n\n※次へ※",
    "result": "※iPad管理画面の進行状況「結果発表」をタップ※\n\n{{booth}}のみなさま、お待たせいたしました。これより、結果をご覧いただきます！\n画面左上のMENUから、「結果発表」をタップしてください。\n\n※※マッチング3組以上の時※※\n本日はなんと◯組◯名の方がマッチング成立いたしました！\n\nマッチングが成立したみなさま、おめでとうございます！この後、お席で再会していただけますので、ご案内までお待ちください。\n\nみなさま、結果はご覧いただけましたでしょうか？\n※巡回※\n\n※次へ※",
    "closing": "それでは、このあとの流れをご説明します。\nアナウンスが終了するまで、みなさま必ずお席でお待ちください。\n\n本日のパーティーはまず、男性、次に女性、最後にマッチングした方の順番でお帰りのご案内をいたします。\nマッチングが成立した男性は、ご起立後、\nマッチングした女性のお席へご移動いただきますようお願いいたします。\n\nまた、間もなくパーティー画面は操作できなくなりますが、会場を出られる前に必ずブラウザ上からパーティー画面の削除をお願いいたします。\n\nそれでは、男性のみなさまからお帰りのご案内をいたします。\n男性のみなさまはナンバーブレートを外していただき、机の上にお戻しください。\nご準備のできた男性よりご移動またはご退席をお願いいたします！\n本日はIBJ Matchingにご参加いただき、ありがとうございました！\n\n※マッチングした方が再会できているか確認※\n\n※男性全員が移動・退席したことを確認※\n\nお待たせいたしました。\n続きまして、女性のみなさまのご退席をご案内いたします。\nお忘れ物のないようお気を付けくださいませ。\n本日はご参加いただき、ありがとうございました！\n\n※マッチングしていない女性が全員退席したことを確認※\n\nマッチングが成立したみなさま、本日は誠におめでとうございます！\n連絡先を交換していただきましたら、お二人でご退席をお願いいたします。\nお忘れ物がございませんようお気を付けくださいませ。\n本日はご来場いただき、誠にありがとうございました！"
  },
  "multiple": {
    "first": "それでは、これよりトークタイムに入ります！\nまずはみなさま一斉に画面の更新をお願いいたします。画面左上のMENUから再度、お相手の方をタップしていただくと、画面が更新されます。\n\nみなさまご準備はよろしいでしょうか？\n画面の操作などで不明な点、不安な点がある方はお声がけください。\n※巡回※\n\nまずは、今、同じお席にいる方が最初のトークタイムのお相手です！\n「こんにちは、◯番の◯◯です」と笑顔でお話を始めてください！\nそれではトークタイムスタートです！\nどうぞみなさま、お話をお楽しみください！",
    "talkWarning": "{{booth}}のみなさま、トークタイム終了30秒前となりました。プロフィール画面の一番下にあるメモ欄をご活用いただき、お話をおまとめください。",
    "move": "※トークタイム終了時（タイマー切り替え時）※\n{{booth}}のみなさま、ご移動のお時間となりました。男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "memo": "{{booth}}のみなさま、トークタイム終了のお時間となりました。\nトークタイム終了となりますが、ここでメモを書くお時間を設けさせていただきます。男性の方はお席のご移動はせず、そのままお待ちください。\n\n{{booth}}のみなさま、トークタイムお疲れ様でした。これで約半分の方とのトークタイムが終了いたしました。\n後半に入る前に、ここで{{memo_time}}間のメモタイムを設けさせていただきますので、ご協力をお願いいたします。\n\n今までお話しした方の印象を、あとで思い出しやすいよう、メモを書き込んでいただくお時間にしたいと思います。選択した異性の方のプロフィール画面を一番下までスクロールしていただくと、メモ欄がございます。\nあとで行う投票の際に思い出しやすくなるよう、お相手の印象やお話ししてみて感じたことをメモとして書き残していただければと思います。\nメモの内容はお相手の方やスタッフには見えませんのでご安心ください。\nメモを記入した後は、保存ボタンのタップを忘れずにお願いいたします。",
    "resume": "※メモタイム終了※\n{{booth}}のみなさま、ご協力ありがとうございました。これにてメモタイム終了となります。\nこれよりトークタイムの後半に移りますので、男性の方はひとつ番号の大きいお席へご移動をお願いいたします。",
    "opening": "{{event_time}}開催、{{booth}}のみなさま、大変お待たせいたしました！\n{{booth}}のご案内をさせていただきます、◯◯と申します。\nみなさまの素敵なご縁をおつなぎできるよう、サポートさせていただきます！\n本日は最後まで、どうぞよろしくお願いいたします！\n\n本日のパーティーは、男性{{male}}名、女性{{female}}名を予定しております。\n今回は{{matching_format}}形式のパーティーです。\nマッチングした方とは、パーティー終了後に、IBJ Matchingアプリ内で専用のチャットルームが開設されます。そのため、お席での再会はございませんこと、あらかじめご了承ください。\n\n{{if_break}}\n\n{{if_late}}\n\n{{if_parallel}}\n\n注意事項をご案内いたします。\nお相手のプロフィール画面のスクリーンショットならびに、パーティー中の直接の連絡先交換はご遠慮いただきますようお願いいたします。マッチングしたお相手とも、IBJ Matchingアプリ内のチャット機能にてやり取りを行っていただきます。みなさまが安心してご参加いただけますよう、ご協力をお願いいたします。\n\n{{if_seat_move}}\n\nみなさま、お相手のプロフィール確認画面までお進みいただけましたでしょうか？\nこれより、私がお席を巡回いたしますので、画面の操作などで不明な点、不安な点がある方はお声がけください。\n※一席ずつ巡回して確認する※\n\nみなさまの画面が確認できましたので、パーティーを進行させていただきます。\nお相手のプロフィール画面の一番下にはメモ欄がございます。お相手の印象を忘れてしまわないよう、メモはこまめにご活用ください。メモの内容はお相手の方やスタッフには一切表示されませんのでご安心ください。\n\n※iPad管理画面で進行状況「トークタイム」をタップ※\n\n※次へ※",
    "talkEnd": "※iPad管理画面で進行状況「いいねタイム」をタップ※\n{{booth}}のみなさま、トークタイム終了のお時間となりました。これですべてのトークタイムが終了となります。\n男性の方は、最初のトークタイムでお座りになっていたお席にご移動をお願いいたします。\n※巡回して全員移動したかを確認※\n\n※次へ※",
    "like": "{{booth}}のみなさま、トークタイムお疲れ様でした！\nまた、男性のみなさま、ご移動のご協力、誠にありがとうございました。\nこれより、投票のお時間に移ります。投票のお時間はこちらのみとなります。\n\nそれではみなさま、お席にご用意しております{{matching_format}}と書かれた説明書の【いいねタイム】をご覧ください。アナウンスを聞いていただきながら、一緒に画面の操作をお願いいたします。\nまず、画面左上のMENUからパーティー進行状況の「いいねタイム」をタップしてください。\n【いいねタイム】は気になるお相手へ【いいね】を送り、その気持ちを伝えることができるお時間です。【いいね】を送る人数の制限はございません！\nこちらのお時間でお互いに【いいね】を送り合っているとマッチングが成立となります！\nこの後、お席での再会はございませんのでご注意ください。\nマッチングした方とは、パーティー終了後にIBJ Matchingアプリ内のチャット機能にてメッセージのやり取りが可能となります。\n少しでも気になると思った方のカードをタップして【いいね】をご選択ください。\nお話しして好印象を持った方・またお話ししたいと感じた方・ぜひ別日でもお会いできる時間を作りたいと感じた方などへ、まずは投票のご協力をお願いいたします。\n\nいいねタイムの残り時間が2分を切りますと、画面右上にタイマーが表示されます。時間内にお相手を選択した後、画面下の「確認画面へ進む」をタップしていただき、「送信完了」までの2段階の手順を進めていただきますようお願いいたします。\n\n※投票中は巡回必須※\n※タイマー終了時に「済」になっていない方には個別にお声がけ。急かさない※\n\n※タイマー終了2分前を目安に※\nみなさまに再度ご案内いたします。\n今回は{{matching_format}}形式のパーティーです。\nこちらのお時間でお互いに【いいね】を送り合っているとマッチングが成立となります！\nこの後、お席での再会はございませんのでご注意ください。\nマッチングした方とは、パーティー終了から1か月間、IBJ Matchingアプリ内のチャット機能にてメッセージのやり取りが可能となります。\nアプリ下部のバー、右から2番目にございます「チャット」をタップしていただきますと、マッチングした方とのチャットルームを、パーティー終了後からご利用いただけます。\nまた、パーティー中の直接の連絡先交換はご遠慮ください。\nマッチングしたお相手ともアプリ上のチャットルームにてやり取りをしていただきますよう、ご協力をお願いいたします。\n\nご不明な点がございましたら、お気軽にお声がけください。\n\n※投票中は巡回必須※\n※タイマー終了時に「済」になっていない方には個別にお声がけ。急かさない※\n※全員が「済」になったらADさんに結果が出たことを共有※\n\n※次へ※",
    "result": "※iPad管理画面の進行状況「結果発表」をタップ※\n\n{{booth}}のみなさま、お待たせいたしました。これより、結果をご覧いただきます。\n画面左上のMENUから、「結果発表」をタップしてください。\n\nマッチングが成立したみなさま、おめでとうございます。\n本日お席での再会はございませんが、マッチングした方とは、パーティー終了から1か月間、IBJ Matchingアプリ内のチャット機能にてメッセージのやり取りが可能となります。ぜひご活用くださいませ！\n\nみなさま、結果はご覧いただけましたでしょうか？\n※巡回※\n\n※次へ※",
    "closing": "それでは、このあとの流れをご説明します。\nアナウンスが終了するまで、みなさま必ずお席でお待ちください。\n本日のパーティーはまず、男性、次に女性の順番でご案内いたします。案内があるまではお席に座ったままでお待ちください。\nまた、間もなくパーティー画面は操作できなくなりますが、会場を出られる前に必ずブラウザ上からパーティー画面の削除をお願いいたします。\n\nそれでは、まずは男性のみなさまからお帰りのご案内をいたします。\n男性のみなさまはナンバーブレートを外していただき、机の上にお戻しください。\n\nご準備のできた男性よりご退席をお願いいたします！\n本日はIBJ Matchingにご参加いただき、ありがとうございました！\n\n※男性が全員退席したことを確認※\n\nお待たせいたしました。\n続きまして、女性のみなさまのご退席をご案内いたします。\nお忘れ物がないようお気を付けくださいませ。\n本日はご参加いただき、誠にありがとうございました！"
  },
  "conditional": {
    "if_break": "⚠️人数差あり⚠️\n人数差の関係上、{{majority_gender}}の方は休憩のお時間がございますこと、あらかじめご了承ください。",
    "if_late": "⚠️遅刻者あり⚠️\n現在、まだ会場に到着されていない方が{{late_count}}名いらっしゃいます。\nご到着次第ご案内させていただきますが、到着されるお時間によっては、全員の方とお顔合わせができない場合や、休憩のお時間が発生する場合がございます。あらかじめご了承ください。",
    "if_parallel": "⚠️同時開催あり⚠️\nまた、本日はお隣のブースでもパーティーを開催しております。こちらのパーティーでは、「{{booth}}のみなさま」とアナウンスさせていただきます。お隣のパーティーのアナウンスで動いてしまわないようご注意ください。",
    "if_seat_move": "⚠️席移動あり⚠️\nそれでは、トークタイム開始前にお席の調整をさせていただきます。恐れ入りますが、お声がけさせていただいたお客さまはお席のご移動にご協力をお願いいたします。\n\n※座席調整を行う※\n\nただいま、{{seat_moves}}ご案内し、ご移動いただきました。番号の順番にずれが生じておりますので、お話をされる際は、必ずお相手の方の番号とお名前をご確認の上、スタートしていただきますようお願いいたします。"
  }
};
if(!(s.initialScriptVersion>=230)){
 for(const [format,store] of [['single',s.singleScripts],['multiple',s.scripts]]){
  const prior={...initialScriptsV229[format],...initialScriptsV229.conditional};
  for(const [key,value] of Object.entries({...initialScriptsV230[format],...initialScriptsV230.conditional})){
   if(!Object.hasOwn(store,key)||store[key]===prior[key])store[key]=value;
  }
 }
 s.initialScriptVersion=230;
}
// v2.31: one-time replacement of supplied scripts, even when edited on this device.
if(!(s.initialScriptVersion>=231)){
 for(const [format,store] of [['single',s.singleScripts],['multiple',s.scripts]]){
  Object.assign(store,initialScriptsV230[format],initialScriptsV230.conditional);
 }
 s.initialScriptVersion=231;
}
// v2.32: update only the requested opening sentence, preserving other saved edits.
if(!(s.initialScriptVersion>=232)){
 const before='{{booth}}のご案内をさせていただきます、◯◯と申します。';
 const after='{{booth}}のご案内を担当いたします、◯◯と申します。';
 for(const store of [s.scripts,s.singleScripts]){
  if(typeof store.opening==='string')store.opening=store.opening.split(before).join(after);
 }
 s.initialScriptVersion=232;
}
let scriptFormat=s.config.format;
const scriptStore=(format=s.config.format)=>format==='single'?s.singleScripts:s.scripts;
const allScriptEntries=()=>workflows[scriptFormat].scripts.map(k=>[k,labels[k]]);
const provisionalNote=()=>'';
const formatName=()=>s.config.format==='single'?'シングル':'複数';
function pendingFlow(title){return `<h1>${title}</h1><section class="card"><h2>シングルマッチング</h2><p>進行工程は未設定です。正式な工程が確定するまで進行・台本は利用できません。</p>${btn('設定へ','tab:settings','primary wide')}</section>`}
function sequence(){if(!workflow().ready)return [];let out=[];for(let i=1;i<=rounds();i++){out.push({key:i===1?'first':s.config.memo>0&&i===Math.ceil(rounds()/2)+1?'resume':'move',label:`トークタイム ${i} / ${rounds()}`,round:i,sec:s.config.talk});if(s.config.memo>0&&i===Math.ceil(rounds()/2))out.push({key:'memo',label:'メモタイム',round:i,sec:s.config.memo})}return out}
function current(){return sequence()[s.index]}
function announcementKey(cur,sec){return cur.key!=='memo'&&sec<=40?'talkWarning':cur.key;}
// Preview the next announcement rather than only the next timer stage.
function nextAnnouncement(cur,sec,next=sequence()[s.index+1]){
 if(cur.key!=='memo'&&sec>40)return {key:'talkWarning',round:cur.round};
 return {key:next?.key||'talkEnd',round:next?.round||rounds()};
}
// During the zero hold, announce the upcoming stage while keeping the timer
// and its actual stage unchanged. Continue previewing the following script.
function announcementPair(cur,sec,next=sequence()[s.index+1]){
 if(sec>0)return {current:{key:announcementKey(cur,sec),round:cur.round},next:nextAnnouncement(cur,sec,next)};
 const active={key:next?.key||'talkEnd',round:next?.round||rounds()};
 if(next){
  return {current:active,next:nextAnnouncement(next,next.sec,sequence()[s.index+2])};
 }
 const stages=workflow().stages;
 return {current:active,next:{key:stages[stages.indexOf('talkEnd')+1]||'result',round:rounds()}};
}
function seconds(){return s.run!==null?Math.max(0,Math.ceil((s.run-Date.now())/1000)):s.remaining??current()?.sec??0}
// Keep each countdown deadline separate from its automatic transition.
const TIMER_ZERO_HOLD=15000;
let finalTimerScrollPending=false;
const timerHoldMs=step=>step?TIMER_ZERO_HOLD:0;
// Keep 00:00 for the first second of the existing 15-second zero hold.
function timerReadout(sec=seconds(),now=Date.now()){
 if(s.stage!=='timer'||sec!==0)return {text:clock(sec),message:false};
 const cur=current(),hold=timerHoldMs(cur);
 const remaining=s.run!==null?Math.max(0,s.run+hold-now):s.holdRemaining;
 if(remaining===null||hold-remaining<1000)return {text:clock(0),message:false};
 const next=sequence()[s.index+1];
 return {text:!next?'全トーク終了':cur.key==='memo'?'後半開始・席移動':next.key==='memo'?'前半終了':'席移動',message:true};
}
function tick(now=Date.now()){
 if(s.stage!=='timer'||s.run===null)return false;
 const steps=sequence();let changed=false,recorded=false;
 while(s.run!==null&&now>=s.run){
  recorded=recordSeatHistory(steps[s.index])||recorded;
  if(now<s.run+timerHoldMs(steps[s.index]))break;
  const end=s.run+timerHoldMs(steps[s.index]);s.index++;changed=true;
  if(s.index>=steps.length){s.stage='talkEnd';finalTimerScrollPending=true;s.run=null;s.remaining=null;s.holdRemaining=null;s.index=steps.length-1;release();break;}
  s.run=end+steps[s.index].sec*1000;
 }
 s.remaining=null;s.holdRemaining=null;if(changed||recorded)save();return changed;
}
function toggleTimerPause(now=Date.now()){
 if(s.run!==null){
  s.remaining=Math.max(0,Math.ceil((s.run-now)/1000));
  s.holdRemaining=timerHoldMs(current())&&now>=s.run?Math.max(0,s.run+timerHoldMs(current())-now):null;
  s.run=null;release();
 }else{
  s.run=s.holdRemaining!==null?now+s.holdRemaining-timerHoldMs(current()):now+seconds()*1000;
  s.remaining=null;s.holdRemaining=null;wake();
 }
}
function adjustCountdown(delta,now=Date.now()){
 if(delta>0&&(s.run!==null?now>=s.run:s.remaining===0)){if(current()?.key==='memo')s.memoSeatHistory=null;else delete s.seatHistory[current()?.round];}
 if(s.run!==null){
  s.run=(delta>0&&now>=s.run?now:s.run)+delta*1000;tick(now);
 }else if(s.holdRemaining!==null&&delta<0){
  s.holdRemaining=Math.max(0,s.holdRemaining+delta*1000);
 }else{
  s.remaining=Math.max(1,seconds()+delta);s.holdRemaining=null;
 }
}
function scriptVars(round=0,format=s.config.format){
 const c=s.config;
 const people=['男','女'].flatMap(sex=>Array.from({length:sex==='男'?c.male:c.female},(_,i)=>`${i+1}${sex}`));
 const participants=people.filter(p=>s.status[p]!=='advance');
 const male=participants.filter(p=>p.endsWith('男')).length,female=participants.length-male;
 const seatMoves=participants.filter(p=>!['late','arrived','noshow'].includes(s.status[p])&&Object.hasOwn(s.seats,p)&&Number(s.seats[p])!==parseInt(p,10)).map(p=>`${parseInt(p,10)}番の${p.endsWith('男')?'男性':'女性'}を${Number(s.seats[p])}番のお席に`);
 return {matching_format:format==='single'?'シングルマッチング':'複数マッチング',male,female,total:male+female,majority_gender:male===female?'同数':male>female?'男性':'女性',gender_difference:Math.abs(male-female),late_count:participants.filter(p=>s.status[p]==='late').length,seat_moves:seatMoves.join('、'),blocked_seats:[...s.blocked].sort((a,b)=>a-b).map(n=>`${n}番`).join('・')||'なし',booth:c.booth,event_time:`${c.eventHour}時${String(c.eventMinute).padStart(2,'0')}分`,talk_time:fmt(c.talk),memo_time:c.memo===0?'なし':fmt(c.memo),rounds:rounds(),current_round:round,remaining_rounds:Math.max(0,rounds()-round)};
}
function hasBreakSeat(config,adjustments,status,blocked,round){
 return seatLayout(config,adjustments,round,blocked).some(r=>!blocked.includes(r.seat)&&(r.男.some(p=>status[p]!=='advance')!==r.女.some(p=>status[p]!=='advance')));
}
function conditionalState(round=s.stage==='timer'?current()?.round||1:1){
 const valid=person=>/^\d+(男|女)$/.test(person)&&parseInt(person,10)>=1&&parseInt(person,10)<=(person.endsWith('男')?s.config.male:s.config.female);
 return {if_break:hasBreakSeat(s.config,s.seats,s.status,s.blocked,round),if_late:Object.keys(s.status).some(p=>valid(p)&&s.status[p]==='late'),if_parallel:s.config.parallel===true,if_seat_move:scriptVars(round).seat_moves!==''};
}
function standardScript(text,vars){return esc(text).replace(/\{\{(\w+)\}\}/g,(all,k)=>Object.hasOwn(vars,k)?`<mark>${esc(vars[k])}</mark>`:all)}
function redScript(html){return html.replace(/※※[^※]+※※|※[^※]*※/g,part=>`<span class="script-red">${part}</span>`)}
function script(key,round=0,format=s.config.format){
 const vars=scriptVars(round,format),store=scriptStore(format),conditions=conditionalState(s.stage==='timer'&&key!=='talkEnd'?(round||current()?.round||1):1);
 if(Object.hasOwn(conditionalLabels,key))return redScript(standardScript(store[key]??conditionalDefaults[key],vars));
 let raw=store[key]||'';
 // Remove whole lines containing only inactive conditional placeholders, avoiding blank gaps.
 raw=raw.split('\n').filter(line=>{const m=line.trim().match(/^\{\{(\w+)\}\}$/);return !m||!Object.hasOwn(conditions,m[1])||conditions[m[1]]&&String(store[m[1]]??'').trim()!==''}).join('\n');
 return redScript(esc(raw).replace(/\{\{(\w+)\}\}/g,(all,k)=>Object.hasOwn(vars,k)?`<mark>${esc(vars[k])}</mark>`:Object.hasOwn(conditions,k)?conditions[k]?standardScript(store[k]??conditionalDefaults[k],vars):'':all));
}
function btn(text,action,cls='',disabled=false){return `<button class="${cls}" data-act="${esc(action)}" ${disabled?'disabled':''}>${esc(text)}</button>`}
const icons={progress:'<circle cx="12" cy="13" r="8"/><path d="M12 9v5l3 2M9 2h6M12 2v3"/>',schedule:'<path d="M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1"/>',scripts:'<path d="M5 3h10l4 4v14H5zM9 11h6M9 15h6"/>',notes:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'};
// Preserve announcement text/height across timer-stage renders so the same
// transition runs at both the 40-second boundary and round changes.
const announcementIds=['currentAnnouncement','nextAnnouncement'];
const announcementAnimations=new WeakMap();
function announcementSnapshot(el){
 if(!el)return null;
 return {html:el.innerHTML,height:el.parentElement.getBoundingClientRect().height};
}
function stopAnnouncementAnimation(el){
 const cleanup=announcementAnimations.get(el);
 if(cleanup)cleanup();
}
function animateAnnouncement(el,prior){
 if(!el||!prior||prior.html===el.innerHTML||!el.animate||document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const viewport=el.parentElement;
 const targetHeight=viewport.getBoundingClientRect().height;
 const old=document.createElement('div');
 old.className='script announcement-outgoing';
 old.innerHTML=prior.html;
 old.setAttribute('aria-hidden','true');
 viewport.appendChild(old);
 const animations=[
  old.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-12px)'}],{duration:130,easing:'ease-in',fill:'both'}),
  el.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],{duration:220,delay:130,easing:'cubic-bezier(.2,.7,.2,1)',fill:'both'}),
  viewport.animate([{height:prior.height+'px'},{height:targetHeight+'px'}],{duration:350,easing:'cubic-bezier(.25,.7,.25,1)',fill:'both'})
 ];
 const cleanup=()=>{
  if(announcementAnimations.get(el)!==cleanup)return;
  announcementAnimations.delete(el);
  for(const animation of animations)animation.cancel();
  old.remove();
 };
 announcementAnimations.set(el,cleanup);
 Promise.allSettled(animations.map(a=>a.finished)).then(cleanup);
}
function changeAnnouncement(el,key,round){
 if(!el||(el.dataset.key===key&&Number(el.dataset.round)===round))return;
 const prior=announcementSnapshot(el);
 stopAnnouncementAnimation(el);
 el.innerHTML=script(key,round);
 el.dataset.key=key;
 el.dataset.round=String(round);
 if(!noteEditing)animateAnnouncement(el,prior);
}
function renderMain(html){
 const main=$('main'),card=$('progressNoteCard'),field=$('progressNote');
 if(tab!=='progress'||!noteEditing||!card||!field||card.parentNode!==main){main.innerHTML=html;return}
 const template=document.createElement('template');template.innerHTML=html;
 const next=template.content.querySelector('#progressNoteCard');
 if(!next||next.parentNode!==template.content){main.innerHTML=html;return}
 const anchor=captureNoteAnchor(field),after=document.createDocumentFragment(),before=document.createDocumentFragment();
 let passed=false;
 for(const node of [...template.content.childNodes]){if(node===next){passed=true;continue}(passed?after:before).append(node)}
 for(const node of [...main.childNodes])if(node!==card)node.remove();
 main.insertBefore(before,card);main.append(after);
 restoreNoteAnchor(anchor);
}
function takeTimerExit(){
 const area=$('timerArea');
 if(s.stage!=='talkEnd'||tab!=='progress'||!area||document.hidden||noteEditing||document.documentElement.classList.contains('memo-open')||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
 const rect=area.getBoundingClientRect();
 if(rect.bottom<=0||rect.top>=window.innerHeight||rect.height<=0)return null;
 const ghost=area.cloneNode(true);
 ghost.removeAttribute('id');ghost.classList.add('timer-area-exit');ghost.inert=true;ghost.setAttribute('aria-hidden','true');
 ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
 ghost.querySelectorAll('button').forEach(el=>{el.disabled=true;el.removeAttribute('data-act')});
 const digits=ghost.querySelector('.digits');if(digits){digits.textContent='全トーク終了';digits.classList.add('timer-message')}
 ghost.style.setProperty('--timer-exit-height',rect.height+'px');
 return ghost;
}
function showTimerExit(ghost){
 if(!ghost)return;
 const heading=$('main').querySelector('.progress-heading');if(!heading)return;
 heading.after(ghost);
 const remove=()=>ghost.remove();ghost.addEventListener('animationend',remove,{once:true});setTimeout(remove,450);
}
// Scroll exactly once, after the finishing timer has left the active layout.
function scrollAfterFinalTimer(){
 if(!finalTimerScrollPending)return;
 if(s.stage!=='talkEnd'){finalTimerScrollPending=false;return;}
 if(tab!=='progress'||noteEditing||document.documentElement.classList.contains('memo-open'))return;
 finalTimerScrollPending=false;
 window.scrollTo({top:0,left:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function render(){const previousAnnouncements=announcementIds.map(id=>announcementSnapshot($(id)));announcementIds.forEach(id=>{const el=$(id);if(el)stopAnnouncementAnimation(el)});cancelSeatDrag();tick();const timerExit=takeTimerExit();if(tab!=='progress'||s.stage==='prep'||s.finished)seatMoveMode=false;if(tab!=='progress'||!['late','arrived','noshow'].includes(s.status[lateChoice]))lateChoice=null;$('context').textContent=`${venues[s.config.venue].name} ｜ ${s.config.booth||'ブース未設定'} ｜ ${formatName()} ｜ 男性${s.config.male}・女性${s.config.female}`;$('nav').innerHTML=Object.entries({progress:'進行',schedule:'予定',scripts:'台本',settings:'設定'}).map(([k,v])=>`<button data-act="tab:${k}" class="${tab===k?'active':''}" aria-current="${tab===k?'page':'false'}"><svg viewBox="0 0 24 24">${icons[k]}</svg>${v}</button>`).join('');renderMain((['progress','schedule'].includes(tab)?provisionalNote():'')+({progress,schedule,scripts,settings}[tab])());showTimerExit(timerExit);if(!noteEditing)announcementIds.forEach((id,i)=>animateAnnouncement($(id),previousAnnouncements[i]));save();updateTimer();scrollAfterFinalTimer()}
function settings(){const c=s.config,locked=s.stage==='timer';return `<div class="settings-heading"><h1>パーティー設定</h1><select aria-label="店舗" data-field="venue" ${locked?'disabled':''}>${Object.entries(venues).map(([key,venue])=>`<option value="${key}" ${c.venue===key?'selected':''}>${venue.name}</option>`).join('')}</select></div><section class="card settings-fields"><label>開催時間</label>${eventTimeFields(c,locked)}<label>開催ブース</label><div class="grid" role="group" aria-label="開催ブース">${venues[c.venue].booths.map((b,i)=>`<button data-act="booth:${i}" aria-pressed="${c.booth===b}" class="booth-choice ${c.venue==='resort'?(i?'booth-seaside':'booth-arabian'):(i?'booth-blue':'booth-orange')} ${c.booth===b?'chosen':''}" ${locked?'disabled':''}>${c.booth===b?'✓ ':''}${b}</button>`).join('')}</div><label>同時開催</label><div class="grid" role="group" aria-label="同時開催">${btn('なし','parallel:0',!c.parallel?'selected':'',locked)}${btn('あり','parallel:1',c.parallel?'selected':'',locked)}</div><label>パーティー形式</label><div class="grid" role="group" aria-label="パーティー形式">${['single','multiple'].map((f,i)=>`<button data-act="format:${f}" aria-pressed="${c.format===f}" class="format-choice ${c.format===f?'selected':''}" ${locked||s.stage!=='prep'&&!s.finished?'disabled':''}>${c.format===f?'✓ ':''}${i?'複数':'シングル'}</button>`).join('')}</div>${!locked&&s.stage!=='prep'&&!s.finished?'<p class="muted format-note">形式は準備段階で変更できます。</p>':''}<div class="grid">${numberField('男性人数','male',c.male,4,12,locked)}${numberField('女性人数','female',c.female,4,12,locked)}</div><label>トーク回数</label><div class="round-stepper" role="group" aria-label="トーク回数">${btn('−','round:-1','round-button',locked||rounds()<=4)}<strong class="round-value">${rounds()}<small>回</small></strong>${btn('＋','round:1','round-button',locked||rounds()>=12)}</div>${rounds()<activeSeats(c,s.blocked).length?'<p class="notice">使用席数を下回っています。</p>':''}<p class="muted">トーク回数の変更時に時間を自動設定します。時間は手動でも変更できます。</p><div class="grid duration-settings">${timeFields('talk',c.talk,locked)}${timeFields('memo',c.memo,locked)}</div>${workflow().ready?`<p class="muted">${c.memo>0?`第${Math.ceil(rounds()/2)}回終了後にメモタイム`:'メモタイムなし'}<br>連続タイマー合計 ${fmt(rounds()*c.talk+c.memo+(rounds()+(c.memo>0?1:0))*TIMER_ZERO_HOLD/1000)}（各タイマー終了後15秒含む）</p>`:''}${locked?'<p class="muted">連続タイマー中は設定を固定しています。</p>':''}${btn('進行画面へ','tab:progress','primary wide')}</section><section class="card"><h2>進行引き継ぎ</h2><button type="button" data-handoff="receive" class="primary wide">引き継ぐ</button></section><section class="card"><h2>パーティーのリセット</h2><p class="muted">進行・参加者情報・メモを消去します。台本と設定は維持します。</p>${btn('新しいパーティー','reset','danger wide')}</section><section class="card"><h2>アプリ情報</h2><p>Ver.2.70</p><p class="muted">更新しても台本・メモは維持します。</p>${btn('最新版を確認・再読み込み','update','primary wide',locked)}<p id="updateStatus" class="muted" role="status"></p></section><p class="muted">端末内保存のみ。機密情報は入力しないでください。</p>`}
function numberField(label,key,value,min,max,locked,hideLabel=false){const id='field-'+key;const unit=key==='male'||key==='female'?'名':key.endsWith('Min')?'分':'秒';return `<div>${hideLabel?'':`<label for="${id}">${label}</label>`}<select id="${id}" ${hideLabel?`aria-label="${key.startsWith('talk')?'トークタイム':'メモタイム'}の${label}"`:''} data-field="${key}" ${locked?'disabled':''}>${(key.endsWith('Sec')?[0,30]:Array.from({length:max-min+1},(_,i)=>min+i)).concat((key.endsWith('Sec')?[0,30]:Array.from({length:max-min+1},(_,i)=>min+i)).includes(Number(value))?[]:[Number(value)]).map(n=>`<option value="${n}" ${n===Number(value)?'selected':''} ${(key.endsWith('Sec')?![0,30].includes(n):n<min||n>max)?'disabled':''}>${n}${unit}</option>`).join('')}</select></div>`}
function eventTimeFields(c,locked){const field=(key,label,values,unit)=>`<div><select aria-label="開催時間の${label}" id="field-${key}" data-field="${key}" ${locked?'disabled':''}>${values.map(n=>`<option value="${n}" ${n===Number(c[key])?'selected':''}>${unit==='分'?String(n).padStart(2,'0'):n}${unit}</option>`).join('')}</select></div>`;return `<div class="grid">${field('eventHour','時',Array.from({length:24},(_,i)=>i),'時')}${field('eventMinute','分',[0,10,20,30,40,50],'分')}</div>`}
function durationOptions(key){return key==='talk'?Array.from({length:21},(_,i)=>300+i*30):[0,...Array.from({length:9},(_,i)=>60+i*30)];}
function timeFields(key,value,locked){const options=durationOptions(key);if(!options.includes(Number(value)))options.push(Number(value));return `<div><label for="field-${key}">${key==='talk'?'トークタイム':'メモタイム'}</label><select id="field-${key}" data-field="${key}" ${locked?'disabled':''}>${options.map(n=>`<option value="${n}" ${n===Number(value)?'selected':''} ${durationOptions(key).includes(n)?'':'disabled'}>${n===0?'なし':fmt(n)}</option>`).join('')}</select></div>`;}
function progressHeading(title){return `<div class="progress-heading"><h1>${esc(title)}</h1><button type="button" class="handoff-heading-button" data-handoff="export" aria-label="進行引き継ぎ">引き継ぎ</button></div>`}
function progress(){if(!workflow().ready)return pendingFlow('パーティー進行').replace('<h1>パーティー進行</h1>',progressHeading('パーティー進行'))+summary();if(s.stage==='timer'){const cur=current(),next=sequence()[s.index+1],sec=seconds(),announcements=announcementPair(cur,sec,next),upcoming=announcements.next;return `${progressHeading('パーティー進行')}<div id="timerArea" class="timer-area"><section class="timer" id="timer"><div class="muted">${esc(cur.label)}</div><div class="digits" id="digits">${clock(seconds())}</div><div id="timerState" class="muted"></div><div class="track"><i id="bar"></i></div><div class="muted">次：${esc(next?.label||labels.talkEnd)}</div></section><div class="row" style="margin-bottom:12px">${btn('−15秒','adjust:-15')}${btn(s.run===null?'再開':'一時停止','pause','primary grow')}${btn('＋15秒','adjust:15')}</div></div><section class="card"><h2>現在のアナウンス</h2><div class="announcement-viewport"><div class="script" id="currentAnnouncement" data-key="${announcements.current.key}" data-round="${announcements.current.round}">${script(announcements.current.key,announcements.current.round)}</div></div></section><section class="card"><h2>次のアナウンス</h2><div class="announcement-viewport"><div class="script" id="nextAnnouncement" data-key="${upcoming.key}" data-round="${upcoming.round}">${script(upcoming.key,upcoming.round)}</div></div></section><p class="muted" id="wakeState"></p>${summary()}${seatChart()}`}
const order=workflow().stages.filter(k=>k!=='timer'),i=order.indexOf(s.stage);return `${progressHeading(s.finished?'パーティー終了':labels[s.stage])}<section class="card"><h2>アナウンス・確認事項</h2><div class="script">${script(s.stage)}</div></section>${s.finished?btn('新しいパーティー','reset','primary wide'):`<div class="row">${btn('戻る','back','',i===0||s.stage==='talkEnd')}${btn(s.stage==='opening'?'トークタイム開始':s.stage==='closing'?'終了する':'次の工程へ','next','primary grow')}</div>`}<div style="height:12px"></div>${summary()}${seatChart()}`}
// Derive seating from original participant IDs, start overrides and talk round.
function activeSeats(config,blocked=[]){return Array.from({length:Math.max(config.male,config.female)},(_,i)=>i+1).filter(n=>!blocked.includes(n))}
function blockedConflict(config,adjustments,status,blocked){
 return seatLayout(config,adjustments,1).some(r=>blocked.includes(r.seat)&&['男','女'].some(sex=>r[sex].some(p=>status[p]!=='advance')));
}
function seatLayout(config, adjustments, round, blocked=[]){
 const count=Math.max(config.male,config.female), active=activeSeats(config,blocked);
 const rows=Array.from({length:count},(_,i)=>({seat:i+1,男:[],女:[]}));
 for(const [sex,n] of [['男',config.male],['女',config.female]]){
  for(let i=1;i<=n;i++){
   const person=`${i}${sex}`, adjusted=Number(adjustments[person]);
   const start=Number.isInteger(adjusted)&&adjusted>=1&&adjusted<=count?adjusted:i;
   const pos=active.indexOf(start);if(pos<0)continue;
   const seat=active[(pos+(sex==='男'?Math.max(0,round-1):0))%active.length];
   rows[seat-1][sex].push(person);
  }
 }
 return rows;
}
function seatUnavailable(people,status){
 const assigned=people.filter(p=>status[p]!=='advance');
 return assigned.length>0&&assigned.every(p=>['late','noshow'].includes(status[p]));
}
// Save the actual seating configuration at each completed talk deadline.
function seatHistorySnapshot(){
 return {male:s.config.male,female:s.config.female,seats:{...s.seats},status:{...s.status},blocked:[...s.blocked]};
}
function recordSeatHistory(step){
 if(!step)return false;
 if(step.key==='memo'){if(s.memoSeatHistory)return false;s.memoSeatHistory={round:step.round,...seatHistorySnapshot()};return true;}
 if(Object.hasOwn(s.seatHistory,step.round))return false;
 s.seatHistory[step.round]=seatHistorySnapshot();return true;
}
// Mark the man who was waiting when a late woman arrived during a talk or memo.
function recordArrivalRest(person){
 if(s.stage!=='timer'||!person.endsWith('女')||s.status[person]!=='late'||seconds()<=0)return;
 const round=current()?.round;if(!round)return;
 const row=seatLayout(s.config,s.seats,round,s.blocked).find(r=>r.女.includes(person));
 const present=p=>!['late','advance','noshow'].includes(s.status[p]);
 if(!row||row.女.some(present))return;
 const men=row.男.filter(present);if(men.length!==1)return;
 if(current().key==='memo')s.memoArrivalRests=[...new Set([...s.memoArrivalRests,men[0]])];
 else s.arrivalRests[round]=[...new Set([...(s.arrivalRests[round]||[]),men[0]])];
}
// Save the phase in which a woman's status was explicitly changed.
function recordFemaleStatusEvent(person,state){
 if(!person.endsWith('女'))return;
 if(state==='late'){delete s.femaleStatusEvents[person];return;}
 if(!['arrived','noshow'].includes(state)||s.status[person]!=='late')return;
 let phase=['prep','reception','opening'].includes(s.stage)?'before':'after';
 if(s.stage==='timer'){
  const step=seconds()>0?current():sequence()[s.index+1];
  if(step)phase=step.key==='memo'?'memo':step.round;
 }
 s.femaleStatusEvents[person]={state,phase};
}
// Restore linked assignments, including hidden CX vacancy assignments.
function seatResetPlan(config,adjustments,person,status={}){
 const next={...adjustments},restored=[];
 function restore(p){
  if(!Object.hasOwn(next,p))return;
  delete next[p];if(status[p]!=='advance')restored.push(p);
  const sex=p.slice(-1),home=Number(p.slice(0,-1));
  const row=seatLayout(config,next,1).find(r=>r.seat===home);
  for(const other of row?.[sex]||[])if(other!==p)restore(other);
 }
 restore(person);return {next,restored};
}
let lateChoice=null;
function seatMovePlan(config,adjustments,round,person,target,status={},blocked=[]){
 const count=Math.max(config.male,config.female),sex=person.slice(-1),rows=seatLayout(config,adjustments,round,blocked),active=activeSeats(config,blocked);
 const source=rows.find(r=>r[sex]?.includes(person));
 if(!source||!Number.isInteger(target)||target<1||target>count||target===source.seat||!active.includes(target))return null;
 const others=rows[target-1][sex].filter(p=>status[p]!=='advance');if(others.length>1)return null;
 const result={...adjustments};
 function assign(p,seat){const shift=sex==='男'?Math.max(0,round-1):0;const start=active[((active.indexOf(seat)-shift)%active.length+active.length)%active.length];if(start===parseInt(p,10))delete result[p];else result[p]=start}
 const vacancy=rows[target-1][sex].find(p=>status[p]==='advance');
 assign(person,target);if(others.length)assign(others[0],source.seat);else if(vacancy)assign(vacancy,source.seat);
 return {result,other:others[0],source:source.seat};
}
// Long-press pointer drag: same-column destinations only.
let seatDrag=null, seatMoveMode=false;
function cancelSeatDrag(){
 const d=seatDrag;if(!d)return;seatDrag=null;clearTimeout(d.timer);d.ghost?.remove();d.source.classList.remove('drag-source');document.querySelectorAll('.drag-over,.drag-allowed').forEach(e=>e.classList.remove('drag-over','drag-allowed'));document.documentElement.classList.remove('seat-dragging');try{if(d.source.hasPointerCapture(d.id))d.source.releasePointerCapture(d.id)}catch(e){}
}
function dragValid(d){return seatMoveMode&&tab==='progress'&&!s.finished&&s.stage===d.stage&&s.index===d.index&&d.source.isConnected&&s.status[d.person]!=='advance'}
function dragTarget(d,x,y){const el=document.elementFromPoint(x,y)?.closest('td[data-seat-sex]');return el?.dataset.seatSex===d.sex&&Number(el.dataset.seatNumber)!==d.origin&&!s.blocked.includes(Number(el.dataset.seatNumber))?el:null}
function moveGhost(d,x,y){if(d.ghost){d.ghost.style.left=x+'px';d.ghost.style.top=y+'px'}document.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));dragTarget(d,x,y)?.classList.add('drag-over')}
document.addEventListener('pointerdown',e=>{
 const source=e.target.closest('[data-drag-person]');if(!seatMoveMode||!source||seatDrag||!e.isPrimary||e.button!==0)return;
 if(tick()){render();return}const cell=source.closest('td');const d={source,id:e.pointerId,person:source.dataset.dragPerson,sex:cell.dataset.seatSex,origin:Number(cell.dataset.seatNumber),stage:s.stage,index:s.index,x:e.clientX,y:e.clientY,active:false};seatDrag=d;
 d.timer=setTimeout(()=>{if(seatDrag!==d||!dragValid(d)){cancelSeatDrag();return}if(tick()){render();return}d.active=true;try{source.setPointerCapture(d.id)}catch(e){}source.classList.add('drag-source');document.documentElement.classList.add('seat-dragging');document.querySelectorAll('td[data-seat-sex="'+d.sex+'"]').forEach(el=>{if(Number(el.dataset.seatNumber)!==d.origin&&!s.blocked.includes(Number(el.dataset.seatNumber)))el.classList.add('drag-allowed')});d.ghost=document.createElement('div');d.ghost.className=source.className.replace('drag-source','')+' drag-ghost';d.ghost.textContent=d.person;document.body.append(d.ghost);moveGhost(d,d.x,d.y)},450);
});
document.addEventListener('pointermove',e=>{const d=seatDrag;if(!d||d.id!==e.pointerId)return;if(!d.active){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>10)cancelSeatDrag();return}e.preventDefault();moveGhost(d,e.clientX,e.clientY)},{passive:false});
document.addEventListener('pointerup',e=>{const d=seatDrag;if(!d||d.id!==e.pointerId)return;const target=d.active&&dragValid(d)?dragTarget(d,e.clientX,e.clientY):null;cancelSeatDrag();if(!target)return;if(tick()){render();return}if(s.stage!==d.stage||s.index!==d.index||tab!=='progress')return;const round=s.stage==='timer'?current().round:1;const plan=seatMovePlan(s.config,s.seats,round,d.person,Number(target.dataset.seatNumber),s.status,s.blocked);if(!plan){alert('移動先の割当を確認してください。');return}if(plan.other&&!confirm(`${plan.other}（${['late','advance','noshow'].includes(s.status[plan.other])?'欠席・遅刻の割当席':'現在の割当席'}）と席を交換しますか？`))return;if(tick()||s.stage!==d.stage||s.index!==d.index){render();return}s.seats=plan.result;save();render()});
for(const event of ['pointercancel','lostpointercapture'])document.addEventListener(event,e=>{if(seatDrag?.id===e.pointerId)cancelSeatDrag()});
window.addEventListener('blur',cancelSeatDrag);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelSeatDrag()});
document.addEventListener('contextmenu',e=>{if(seatMoveMode&&e.target.closest('[data-drag-person]'))e.preventDefault()});
function seatChart(){
 if(s.stage==='prep'||s.finished)return '';
 const round=s.stage==='timer'?current().round:1;
 const rows=seatLayout(s.config,s.seats,round,s.blocked);
 const canBlock=seatMoveMode&&['reception','opening'].includes(s.stage);
 const caption=s.stage==='timer'?(current().key==='memo'?`メモタイム（第${round}回の座席を維持）`:`第${round}回の座席`):['reception','opening'].includes(s.stage)?'初期座席':'初期座席（トーク終了後）';
 const present=p=>s.status[p]!=='advance';
 const cell=(people,sex)=>{const occupied=people.filter(present);return occupied.length?occupied.map(p=>`<span data-drag-person="${esc(p)}" class="seat-person ${seatMoveMode?'seat-draggable':''} ${sex==='男'?'seat-male':'seat-female'}${['late','noshow','arrived'].includes(s.status[p])?' seat-'+s.status[p]:''}">${esc(p)}</span>`).join(''):`<span class="seat-empty">${people.some(p=>s.status[p]==='advance')?'✕':'ー'}</span>`};
 const conflict=rows.some(r=>['男','女'].some(sex=>r[sex].filter(present).length>1));
 return `<section class="card seat-card${seatMoveMode?' seat-editing':''}"><div class="row between"><h2>現在の座席</h2><div class="row seat-heading-actions"><span class="pill">${rows.length-s.blocked.length}席使用</span>${btn(seatMoveMode?'完了':'座席調整','seatMoveMode',seatMoveMode?'primary':'')}</div></div><p class="muted">${esc(caption)}</p>${canBlock?'<p class="muted">席番号をタップしてブロック・解除（CX以外の割当がない席のみ）。</p>':''}${seatMoveMode?'<p class="muted">参加者を長押しして同じ性別の席へドラッグ。終了したら「完了」を押してください。</p>':''}${conflict?'<p class="notice">同じ席に複数人が割り当てられています。席移動を確認してください。</p>':''}<table class="seat-table"><thead><tr><th scope="col">席</th><th scope="col">男性</th><th scope="col">女性</th></tr></thead><tbody>${rows.map(r=>`<tr class="${s.blocked.includes(r.seat)?'seat-blocked':''}"><th scope="row"><button class="seat-number" data-act="seatBlock:${r.seat}" aria-pressed="${s.blocked.includes(r.seat)}" ${canBlock?'':'disabled'}>${r.seat}</button></th>${s.blocked.includes(r.seat)?'<td colspan="2">ブロック中</td>':['男','女'].map(sex=>`<td data-seat-sex="${sex}" data-seat-number="${r.seat}" class="${(r[sex].filter(present).length>1?'seat-conflict':!r[sex].some(present)&&r[sex].some(p=>s.status[p]==='advance')?'seat-vacant':'')+(seatUnavailable(r[sex],s.status)?' seat-unavailable':'')}">${cell(r[sex],sex,r.seat)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="muted seat-legend">${s.stage==='timer'?'<span>男性は次のトークで次の使用席へ（ブロック席を飛ばす）。</span>':''}<span>✕：CX</span><span>ー：空席</span><span class="seat-late-key">オレンジ：遅刻中</span><span class="seat-noshow-key">赤：無断CX</span><span class="seat-arrived-key">緑：遅刻後到着</span></div>${seatMoveMode&&visibleSeatMoves().length?`<div class="seat-reset-list"><small>席移動の解除</small>${visibleSeatMoves().map(([p,n])=>`<div class="row between"><span>${esc(p)} → ${n}スタート</span>${btn('元に戻す','seatDelete:'+p)}</div>`).join('')}</div>`:''}</section>`;
}
function visibleSeatMoves(){return Object.entries(s.seats).filter(([p])=>!['advance','noshow'].includes(s.status[p]))}
function noteCard(){return `<section class="card progress-note-card" id="progressNoteCard"><div class="row between memo-heading"><h2>メモ</h2>${btn(noteEditing?'完了':'編集',noteEditing?'noteDone':'noteEdit','note-edit'+(noteEditing?' primary':''))}</div>${noteEditing?`<textarea id="progressNote" rows="5" aria-label="メモ" placeholder="メモを入力">${esc(s.note)}</textarea><small>自動保存</small>`:`<div class="script progress-note-text">${esc(s.note)}</div>`}</section>`}
// A keyboard can dismiss on iOS without blurring the textarea. Observe the
// visual viewport only after a real keyboard-sized reduction was detected.
let noteKeyboardSession=null,noteKeyboardTimer=0,noteBlurTimer=0,noteRevealTimer=0,noteCloseTimer=0;
let noteScrollSession=null,noteOpeningFrame=0;
const NOTE_OPEN_DURATION=300;
// During editing, only the content scrolls. The timer and navigation are
// siblings of that scroller, with their ordinary viewport-fixed positioning.
function noteScroller(){return $('pageScroll')}
function sizeNoteScroller(){
 if(!noteScrollSession)return;
 const v=noteViewportMetrics();
 document.documentElement.style.setProperty('--note-scroll-height',v.height+'px');
}
function lockNoteScroller(){
 const sc=noteScroller();
 if(!sc||noteScrollSession)return;
 const y=window.scrollY,x=window.scrollX;
 noteScrollSession={x,y};
 sizeNoteScroller();
 document.documentElement.classList.add('note-scroll-locked');
 window.scrollTo({top:0,left:0,behavior:'instant'});
 sc.scrollTop=y;
}
function unlockNoteScroller(){
 if(!noteScrollSession)return;
 const sc=noteScroller(),pos=noteScrollSession;
 const y=sc?.scrollTop??pos.y;
 noteScrollSession=null;
 document.documentElement.classList.remove('note-scroll-locked');
 document.documentElement.style.removeProperty('--note-scroll-height');
 if(sc)sc.scrollTop=0;
 window.scrollTo({top:y,left:pos.x,behavior:'instant'});
}
// Preserve a visible textarea's exact viewport position through synchronous
// changes above it, including shortening scripts and whole-round renders.
function captureNoteAnchor(field){
 if(!noteEditing||!noteScrollSession||!field)return null;
 const sc=noteScroller(),r=field.getBoundingClientRect(),b=noteVisibleBounds();
 if(!sc||r.bottom<=b.top||r.top>=b.bottom)return null;
 return {field,top:r.top};
}
function restoreNoteAnchor(anchor){
 if(!anchor||!noteScrollSession||$('progressNote')!==anchor.field)return;
 const sc=noteScroller();
 if(!sc)return;
 const delta=anchor.field.getBoundingClientRect().top-anchor.top;
 if(Math.abs(delta)>0.5)sc.scrollTop+=delta;
}
function noteViewportMetrics(){
 const vv=window.visualViewport,valid=vv&&vv.scale<=1.05&&Number.isFinite(vv.height)&&vv.height>0;
 return {height:valid?vv.height:window.innerHeight,top:valid?(vv.offsetTop||0):0,layout:window.innerHeight,width:window.innerWidth};
}
function noteKeyboardPhase(session,v){
 if(Math.abs(v.width-session.width)>80){
  session.width=v.width;session.base=Math.max(v.height,v.layout);session.seen=false;
 }
 if(!session.seen)session.base=Math.max(session.base,v.height,v.layout);
 const covered=Math.max(session.base-v.height,v.layout-v.height);
 if(covered>=120)session.seen=true;
 return session.seen&&covered<=60;
}
function stopNoteKeyboardWatch(){
 cancelNoteOpeningScroll();
 clearTimeout(noteKeyboardTimer);clearTimeout(noteBlurTimer);clearTimeout(noteRevealTimer);clearTimeout(noteCloseTimer);
 noteKeyboardTimer=noteBlurTimer=noteRevealTimer=noteCloseTimer=0;noteKeyboardSession=null;unlockNoteScroller();
}
function startNoteKeyboardWatch(){
 stopNoteKeyboardWatch();
 const v=noteViewportMetrics();
 noteKeyboardSession={base:Math.max(v.height,v.layout),width:v.width,seen:false,closing:false,revealed:false,revealPass:0,manualScroll:false};
}
function noteVisibleBounds(){
 const v=noteViewportMetrics();
 const mini=$('floatingTimer');
 const offset=noteScrollSession?0:v.top;
 const top=offset+(!mini||mini.hidden?0:Math.max(0,mini.getBoundingClientRect().bottom||mini.getBoundingClientRect().height))+12;
 return {top,bottom:offset+v.height-(noteScrollSession?20:48)};
}
function noteFieldVisible(field){
 const r=field.getBoundingClientRect(),b=noteVisibleBounds();
 return r.top>=b.top-2&&r.bottom<=b.bottom+2;
}
// Native focus performs the initial scroll. Never reverse it while the
// keyboard is visible: Safari can temporarily report a high offsetTop during
// its own pan, so trying to align the top of the field can push it behind the
// keyboard. Only compensate for an obscured bottom edge.
function noteRevealDelta(r,b){
 const room=b.bottom-b.top;
 if(room<=0)return 0;
 return Math.max(0,r.height>room?r.top-b.top:r.bottom-b.bottom);
}
// Aim for the heading, not the textarea: the Done button must remain
// below the fixed mini timer, including on a small keyboard viewport.
function noteEditorScrollDelta(field,b,initial=false){
 const heading=$('progressNoteCard')?.querySelector('.memo-heading');
 if(!heading)return noteRevealDelta(field.getBoundingClientRect(),b);
 const h=heading.getBoundingClientRect(),r=field.getBoundingClientRect();
 const limit=h.top-(b.top+8);
 if(initial||limit<0)return limit;
 // Do not scroll the heading under the timer to expose the last few pixels
 // of the field on a short screen. Manual scrolling is still available.
 return Math.min(limit,Math.max(0,r.bottom-b.bottom));
}
function scrollNoteEditor(sc,delta){
 if(Math.abs(delta)>3)sc.scrollBy({top:delta,left:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
// Mobile Safari does not expose the keyboard animation duration. Approximate
// it with a 300 ms eased animation starting in the same event as focus,
// independent of the scroll distance and the browser's native smooth speed.
function cancelNoteOpeningScroll(){
 if(noteOpeningFrame){cancelAnimationFrame(noteOpeningFrame);noteOpeningFrame=0}
}
function animateNoteOpeningScroll(sc,field){
 cancelNoteOpeningScroll();
 const session=noteKeyboardSession;
 const delta=noteEditorScrollDelta(field,noteVisibleBounds(),true);
 if(Math.abs(delta)<=3)return;
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){scrollNoteEditor(sc,delta);return}
 const start=performance.now();
 let previous=0;
 const move=now=>{
  noteOpeningFrame=0;
  if(noteKeyboardSession!==session||!noteEditing||session?.closing||session?.manualScroll||$('progressNote')!==field||document.activeElement!==field)return;
  const t=Math.min(1,Math.max(0,(now-start)/NOTE_OPEN_DURATION));
  const progress=t*t*(3-2*t);
  // Measure the remaining distance rather than fixing an absolute scrollTop.
  // A simultaneous script-height change or mini-timer appearance can then
  // adjust the destination without racing this animation.
  const remaining=noteEditorScrollDelta(field,noteVisibleBounds(),true);
  sc.scrollTop+=remaining*(progress-previous)/Math.max(1e-6,1-previous);
  previous=progress;
  if(t<1)noteOpeningFrame=requestAnimationFrame(move);
  else if(session?.seen)scheduleNoteReveal();
 };
 noteOpeningFrame=requestAnimationFrame(move);
}
function scheduleNoteReveal(){
 const session=noteKeyboardSession;
 if(!noteEditing||!session||session.closing||!session.seen||session.manualScroll)return;
 clearTimeout(noteRevealTimer);
 const reveal=()=>{
  noteRevealTimer=0;
  const field=$('progressNote');
  if(noteKeyboardSession!==session||session.closing||session.manualScroll||!field||document.activeElement!==field||noteKeyboardPhase(session,noteViewportMetrics()))return;
  if(noteOpeningFrame){scheduleNoteReveal();return}
  const b=noteVisibleBounds();
  const delta=noteScrollSession?noteEditorScrollDelta(field,b):noteRevealDelta(field.getBoundingClientRect(),b);
  scrollNoteEditor(noteScrollSession?noteScroller():window,delta);
  // Verify once after the native pan and any smooth correction have completed.
  // A late iOS viewport update must not send the page back down.
  if(session.revealPass===0){session.revealPass=1;noteRevealTimer=setTimeout(reveal,450)}
  else session.revealed=true;
 };
 noteRevealTimer=setTimeout(reveal,220);
}
function noteUserScroll(){
 const session=noteKeyboardSession;
 if(!session)return;
 session.manualScroll=true;cancelNoteOpeningScroll();clearTimeout(noteRevealTimer);noteRevealTimer=0;
}
function noteViewportScroll(){
 const session=noteKeyboardSession;
 if(noteEditing&&session?.seen&&!session.closing&&!session.revealed&&session.revealPass===0&&!session.manualScroll)scheduleNoteReveal();
}
function checkNoteKeyboard(){
 const session=noteKeyboardSession;
 if(!noteEditing||tab!=='progress'||!session)return;
 sizeNoteScroller();
 const closed=noteKeyboardPhase(session,noteViewportMetrics());
 if(!closed){
  clearTimeout(noteKeyboardTimer);noteKeyboardTimer=0;
  if(!session.revealed&&!session.closing&&session.seen&&session.revealPass===0)scheduleNoteReveal();
  return;
 }
 clearTimeout(noteRevealTimer);noteRevealTimer=0;
 if(!session.revealed)session.revealPass=0;
 if(noteKeyboardTimer)return;
 noteKeyboardTimer=setTimeout(()=>{
  noteKeyboardTimer=0;
  if(noteEditing&&tab==='progress'&&noteKeyboardSession===session&&noteKeyboardPhase(session,noteViewportMetrics()))finishNoteEditing(session.restoreFocus===true);
 },160);
}
// Update only the note card; replacing the page during focus or blur causes
// Safari to lose its scroll position while the software keyboard animates.
function renderNoteCard(){
 const card=$('progressNoteCard');
 if(!card)return;
 const template=document.createElement('template');template.innerHTML=noteCard();
 card.replaceChildren(...template.content.firstElementChild.childNodes);
}
function finishNoteEditing(restoreFocus=false){
 const field=$('progressNote');
 if(field){s.note=field.value;save();if(document.activeElement===field)field.blur()}
 noteEditing=false;renderNoteCard();stopNoteKeyboardWatch();
 if(restoreFocus)$('progressNoteCard')?.querySelector('.note-edit')?.focus({preventScroll:true});
 scrollAfterFinalTimer();
}
function setNoteEditing(editing,restoreFocus=true){
 if(tab!=='progress'||noteEditing===editing)return;
 if(editing){
  startNoteKeyboardWatch();noteEditing=true;lockNoteScroller();renderNoteCard();
  const field=$('progressNote');
  if(field){
   const end=field.value.length;field.setSelectionRange(end,end);
   // Focus within the isolated scroller without native document panning.
   // Scroll the heading into view smoothly instead of jumping to the field.
   if(noteScrollSession){
    const sc=noteScroller();
    field.focus({preventScroll:true});
    animateNoteOpeningScroll(sc,field);
   }else field.focus();
   field.scrollTop=field.scrollHeight;checkNoteKeyboard()
  }
  return;
 }
 const session=noteKeyboardSession,field=$('progressNote');
 if(!session||!session.seen||noteKeyboardPhase(session,noteViewportMetrics())){finishNoteEditing(restoreFocus);return}
 if(session.closing)return;
 session.closing=true;session.restoreFocus=restoreFocus;cancelNoteOpeningScroll();
 clearTimeout(noteRevealTimer);noteRevealTimer=0;
 if(field){s.note=field.value;save();field.blur()}
 // Keep the textarea (and thus the page height) in place until the keyboard
 // is gone. A fallback handles browsers which never send a final resize.
 noteCloseTimer=setTimeout(()=>{if(noteKeyboardSession===session)finishNoteEditing(restoreFocus)},800);
}

function participantInfoChip(person){return `<span class="participant-info-chip ${person.endsWith('男')?'seat-male':'seat-female'}">${esc(person)}</span>`}
function participantInfoGroups(){
 const blocked=[...s.blocked].sort((a,b)=>a-b);
 const moves=Object.fromEntries(visibleSeatMoves());
 const movedPeople=sortFriendGroup(Object.keys(moves));
 return `${blocked.length?`<div class="line participant-info-group"><small>ブロック席</small><div class="participant-info-chips">${blocked.map(n=>`<span class="participant-info-chip participant-block-chip">${esc(n)}番</span>`).join('')}</div></div>`:''}${movedPeople.length?`<div class="line participant-info-group"><small>席移動</small><div class="participant-move-list">${movedPeople.map(p=>`<div class="participant-move-row">${participantInfoChip(p)}<span class="participant-move-arrow" aria-hidden="true">→</span><span class="participant-move-target">${esc(moves[p])}スタート</span></div>`).join('')}</div></div>`:''}${s.friends.length?`<div class="line participant-info-group"><small>友人</small><div class="participant-friend-list">${s.friends.map((g,i)=>`<div class="participant-friend-row"><span class="participant-friend-label">友人${i+1}</span><div class="participant-info-chips">${sortFriendGroup(g).map(participantInfoChip).join('')}</div></div>`).join('')}</div></div>`:''}`;
}
function summary(){return `<section class="card participant-summary"><div class="row between memo-heading"><h2>参加者情報</h2>${btn('編集','memoOpen','memo-edit')}</div>${Object.entries(statusLabels).map(([k,v])=>{let p=statusPeople(k);return p.length?`<div class="line participant-status-row ${k}"><small>${v}</small><div class="participant-status-values">${p.map(x=>k!=='advance'?`<button class="tag late-tap" data-act="lateChoice:${esc(x)}" aria-expanded="${lateChoice===x}">${esc(x)}</button>`:`<span class="tag">${esc(x)}</span>`).join('')}</div></div>${lateChoice&&k!=='advance'&&s.status[lateChoice]===k?`<div class="late-options" role="group" aria-label="${esc(lateChoice)}のステータス変更"><strong>${esc(lateChoice)} のステータス変更</strong><div class="grid">${s.status[lateChoice]==='late'?btn('到着','lateChange:arrived:'+lateChoice,'primary')+btn('無断CX','lateChange:noshow:'+lateChoice,'danger'):btn('遅刻中に戻す','lateChange:late:'+lateChoice,'primary wide')}</div>${btn('登録解除','status:delete:'+lateChoice,'wide')}${btn('閉じる','lateClose','wide')}</div>`:''}`:''}).join('')}${participantInfoGroups()}${!s.blocked.length&&!Object.keys(s.status).length&&!Object.keys(s.seats).length&&!s.friends.length?'<p class="muted">登録なし</p>':''}</section>`+noteCard()}
function schedule(){if(!workflow().ready)return pendingFlow('全体予定');const list=workflow().stages.flatMap(key=>key==='timer'?sequence().map((x,i)=>({...x,key:'timer',idx:i})):[{key,label:labels[key]}]);const pos=list.findIndex(x=>x.key===s.stage&&(x.key!=='timer'||x.idx===s.index));return `<h1>全体予定</h1><section class="card">${list.map((x,i)=>`<div class="line row between ${s.finished||i<pos?'done':i===pos?'current':''} "><span>${s.finished||i<pos?'✓':i===pos?'●':'○'}　${esc(x.label)}</span><small>${x.sec?fmt(x.sec):''}</small></div>`).join('')}</section>`}
function variableExamples(){const vars=scriptVars(3,scriptFormat),items=[['matching_format','マッチング形式'],['male','男性人数'],['female','女性人数'],['majority_gender','参加人数が多い方'],['gender_difference','人数差'],['late_count','遅刻者数'],['seat_moves','席移動すべて（遅刻中を除く）'],['talk_time','トーク時間'],['memo_time','メモ時間'],['booth','ブース'],['blocked_seats','ブロック席'],['rounds','全回数'],['event_time','開催時間'],['current_round','現在回'],['remaining_rounds','残り回数']];return `<p class="muted">行をタップすると変数をコピーできます。変換例は現在の設定値です。マッチング形式は表示中の台本の形式です。人数はCXを除いた人数です。現在回・残り回数は第3回の例です。</p><table class="variable-examples"><thead><tr><th scope="col">変数・説明</th><th scope="col">変換例</th></tr></thead><tbody>${items.map(([k,label])=>`<tr data-copy-variable="${k}" tabindex="0" aria-label="{{${k}}} をコピー"><td><code>{{${k}}}</code><small>${label}</small></td><td>${esc(vars[k])}</td></tr>`).join('')}</tbody></table>`}
function scriptAccordion(id,label,content){return `<div class="script-accordion"><button type="button" class="accordion-toggle" data-accordion aria-expanded="false" aria-controls="${id}">${label}<span class="accordion-chevron" aria-hidden="true"></span></button><div id="${id}" class="accordion-panel" aria-hidden="true" inert><div class="accordion-clip"><div class="accordion-content">${content}</div></div></div></div>`}
function conditionalEditors(){
 const conditions=conditionalState();
 return `<section class="card"><h2>条件付き文章変数</h2><p class="muted">条件を満たしたときだけ台本に文章を挿入します。文章内に通常の変数を使用できます。変数名をタップするとコピーできます。</p>${scriptAccordion('conditional-editors','文章変数一覧',Object.entries(conditionalLabels).map(([k,label])=>`<section class="conditional-editor"><h3>${label}</h3><code data-copy-variable="${k}" role="button" tabindex="0" aria-label="{{${k}}} をコピー">{{${k}}}</code>${scriptAccordion('conditional-detail-'+k,'編集・プレビュー',`<p class="muted">現在の条件：${conditions[k]?'該当':'非該当'}</p><textarea rows="4" data-script="${k}" aria-label="${label}の文章">${esc(scriptStore(scriptFormat)[k])}</textarea><p class="muted">文章の変換例（条件に関係なく表示）</p><div class="script" data-script-preview="${k}">${script(k,0,scriptFormat)}</div>`)}</section>`).join(''))}</section>`;
}
function scripts(){return `<h1>台本</h1><div class="script-format-bar" role="group" aria-label="台本の形式">${['single','multiple'].map(f=>`<button data-act="scriptFormat:${f}" aria-pressed="${scriptFormat===f}" class="${scriptFormat===f?'selected':''}">${f==='single'?'シングル':'複数'}</button>`).join('')}</div><div id="scriptPages"><div class="script-slide-page"><p class="muted">台本の内容を編集できます。変数は設定値で置換されます。※で挟んだ文字は※も含めて赤文字になります。</p><section class="card">${scriptAccordion('variable-examples-panel','利用できる変数（変数例）',variableExamples())}</section>${conditionalEditors()}${allScriptEntries().map(([k,v])=>`<section class="card"><h2>${v}</h2><textarea rows="4" data-script="${k}">${esc(scriptStore(scriptFormat)[k])}</textarea>${scriptAccordion('preview-'+k,'プレビュー',`<div class="script" data-script-preview="${k}">${script(k,0,scriptFormat)}</div>`)}</section>`).join('')}</div></div>`}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-accordion]');if(!b)return;const panel=document.getElementById(b.getAttribute('aria-controls'));if(!panel)return;const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(open));panel.setAttribute('aria-hidden',String(!open));panel.inert=!open;panel.classList.toggle('expanded',open)});
const statusLabels={late:'遅刻中',advance:'CX',noshow:'無断CX',arrived:'遅刻後到着'};
function statusPeople(k){return sortFriendGroup(Object.keys(s.status).filter(p=>s.status[p]===k))}
let memoManage=false;
function memoPersonButton(p){
 const status=s.status[p], short={late:'遅刻中',advance:'CX',noshow:'無断CX',arrived:'到着済'};
 const groups=s.friends.flatMap((g,i)=>g.includes(p)?[i+1]:[]);
 const friendRemoving=kind==='friend'&&editFriend>=0&&groups.includes(editFriend+1)&&!selected.includes(p);
 const friendLabels=groups.map(n=>friendRemoving&&n===editFriend+1?'解除':'友人'+n);
 const pending=selected.includes(p),registered=['late','advance'].includes(kind)&&status===kind,removing=registered&&pending,picked=registered?!pending:pending,labels=[statusLabels[status],...groups.map(n=>'友人'+n),removing||friendRemoving?'解除':registered?'タップして解除を選択':pending&&kind!=='friend'?'登録予定':''].filter(Boolean);
 return `<button class="memo-person${picked?' selected':''}${picked?' status-selected':''}" data-act="person:${esc(p)}" aria-pressed="${picked}" aria-label="${esc([p,...labels].join('、'))}"><span class="memo-person-number">${esc(p)}${picked?' ✓':''}</span><span class="memo-person-status ${removing?'pending-remove':short[status]?status:''}">${removing?'解除':short[status]||'&nbsp;'}</span><span class="memo-person-friend">${friendRemoving?esc(friendLabels.join('・')):groups.length?'友人'+groups.join('・'):'&nbsp;'}</span></button>`;
}
function friendGroupPicker(){
 return `<div class="memo-friend-groups" role="group" aria-label="編集する友人グループ">${[-1,...s.friends.map((_,i)=>i)].map(i=>`<button type="button" data-act="friendGroup:${i}" aria-pressed="${editFriend===i}" class="${editFriend===i?'selected':''}">${i<0?'＋ 新規':'友人'+(i+1)}</button>`).join('')}</div>`;
}
function friendSame(a,b){return a.length===b.length&&a.every(p=>b.includes(p))}
function friendSubmit(){
 if(editFriend>=0&&!s.friends[editFriend])return;
 if(editFriend>=0&&selected.length<2){
  if(!confirm('友人'+(editFriend+1)+'を削除しますか？'))return;
  s.friends.splice(editFriend,1);selected=[];editFriend=-1;save();render();return;
 }
 if(selected.length<2)return;
 const group=sortFriendGroup(selected),previous=editFriend>=0?s.friends[editFriend]:[];
 if(friendSame(previous,group))return;
 if(s.friends.some((g,i)=>i!==editFriend&&friendSame(g,group))){alert('同じ友人グループが登録済みです。');return}
 const overlapping=group.filter(p=>!previous.includes(p)&&s.friends.some((g,i)=>i!==editFriend&&g.includes(p)));
 if(overlapping.length&&!confirm(overlapping.join('・')+' は別の友人グループにも登録されています。このまま登録しますか？'))return;
 if(editFriend>=0)s.friends[editFriend]=group;else{editFriend=s.friends.length;s.friends.push(group)}
 selected=[...group];save();render();
}
function historyPerson(p,data,sex){
 const state=data.status[p],event=sex==='女'?s.femaleStatusEvents[p]:null;
 const phase=event&&event.state===state?(typeof event.phase==='number'?event.phase+'回':({before:'開始前',memo:'メモ',after:'終了後'})[event.phase]):'';
 const annotation=phase?phase+(state==='arrived'?'到着':'CX'):'';
 return `<span class="history-person history-${sex==='男'?'male':'female'} history-status-${state||'present'}">${esc(p)}${annotation?`<small class="history-event">${esc(annotation)}</small>`: ''}</span>`;
}
function historyVacantCX(people,data){
 return people.length>0&&people.every(p=>data.status[p]==='advance');
}
function historyPeople(people,data,sex){
 const assigned=people.filter(p=>data.status[p]!=='advance');
 return assigned.length?assigned.map(p=>historyPerson(p,data,sex)).join(''):historyVacantCX(people,data)?'<span class="history-cross" aria-label="CXによる空席">✕</span>':'<span class="history-empty">ー</span>';
}
function seatHistoryMarkup(){
 const latest=seatHistorySnapshot(),cur=s.stage==='timer'?current():null,ended=!['prep','reception','opening','timer'].includes(s.stage);
 const saved=[...Object.values(s.seatHistory),...(s.memoSeatHistory?[s.memoSeatHistory]:[])],count=Math.max(latest.male,latest.female,...saved.flatMap(x=>[x.male,x.female]));
 const total=Math.max(rounds(),...Object.keys(s.seatHistory).map(Number));
 const leftRows=seatLayout(latest,latest.seats,1,latest.blocked);
 const columns=Array.from({length:total},(_,i)=>{
  const round=i+1,record=s.seatHistory[round],past=!!record||ended||!!cur&&(round<cur.round||round===cur.round&&(cur.key==='memo'||seconds()===0));
  const data=record||(past?null:latest);
  return {round,phase:past?'past':cur&&round===cur.round?'now':'future',data,rows:data?seatLayout(data,data.seats,round,data.blocked):[]};
 });
 const memoRound=s.memoSeatHistory?.round||sequence().find(step=>step.key==='memo')?.round;
 if(memoRound){
  const record=s.memoSeatHistory;
  const past=!!record||ended||!!cur&&(cur.round>memoRound||cur.round===memoRound&&cur.key==='memo'&&seconds()===0);
  const data=record||(past?null:latest);
  const phase=past?'past':cur?.key==='memo'&&cur.round===memoRound?'now':'future';
  columns.splice(memoRound,0,{round:memoRound,memo:true,phase,data,rows:data?seatLayout(data,data.seats,memoRound,data.blocked):[]});
 }
 const absent=p=>['late','advance','noshow'].includes(p);
 const td=(c,i)=>{
  if(!c.data)return `<td class="history-${c.phase} history-missing">未記録</td>`;
  const row=c.rows[i],data=c.data;
  if(!row)return `<td class="history-${c.phase} history-missing">ー</td>`;
  if(data.blocked.includes(i+1))return `<td class="history-${c.phase} history-blocked" aria-label="ブロック席"></td>`;
  const male=row.男.filter(p=>!absent(data.status[p])),female=row.女.filter(p=>!absent(data.status[p]));
  const restColor=row.女.some(p=>data.status[p]==='noshow')?' history-break-noshow':row.女.some(p=>data.status[p]==='late')?' history-break-late':'';
  const rest=male.length===1&&female.length===0,arrivedRest=male.length===1&&female.length===1&&(c.memo?s.memoArrivalRests:s.arrivalRests[c.round]||[]).includes(male[0]);
  return `<td class="history-${c.phase}${historyVacantCX(row.男,data)?' history-cx':seatUnavailable(row.男,data.status)?' history-unavailable':''}"><div class="history-cell-content">${historyPeople(row.男,data,'男')}${male.length>1||female.length>1?'<small class="history-check">要確認</small>':rest?`<small class="history-break${restColor}">休憩</small>`:arrivedRest?'<small class="history-break history-break-arrived">休憩</small>':''}</div></td>`;
 };
 return `<table class="seat-history-table" style="--history-columns:${columns.length+2}" aria-label="席ごとのトーク履歴"><thead><tr><th scope="col" class="history-seat">席</th><th scope="col" class="history-woman">女性<small>現在</small></th>${columns.map(c=>`<th scope="col" class="history-${c.phase}${c.memo?' history-memo':''}">${c.memo?'メモ':c.round+'回'}<small>${{past:'終了',now:'進行中',future:'予定'}[c.phase]}</small></th>`).join('')}</tr></thead><tbody>${Array.from({length:count},(_,i)=>`<tr><th scope="row" class="history-seat${latest.blocked.includes(i+1)?' history-blocked':''}">${i+1}番</th><td class="history-woman${latest.blocked.includes(i+1)?' history-blocked':historyVacantCX(leftRows[i]?.女||[],latest)?' history-cx':seatUnavailable(leftRows[i]?.女||[],latest.status)?' history-unavailable':''}"><div class="history-cell-content">${latest.blocked.includes(i+1)?'ブロック':historyPeople(leftRows[i]?.女||[],latest,'女')}</div></td>${columns.map(c=>td(c,i)).join('')}</tr>`).join('')}</tbody></table>`;
}
function seatHistoryPanel(){
 return `<section class="card seat-history-card"><div id="seatHistoryContent" class="seat-history-scroll" tabindex="0">${seatHistoryMarkup()}</div><p class="muted">横にスクロールして全回を確認できます。終了済みの回は終了時の座席・出欠、今後は現在の設定から計算します。</p><p class="muted">「未記録」は更新前などの履歴です。</p></section>`;
}
function refreshSeatHistory(){
 const el=$('seatHistoryContent');if(!el)return;
 const html=seatHistoryMarkup();if(el.dataset.markup===html)return;
 const x=el.scrollLeft;el.innerHTML=html;el.dataset.markup=html;el.scrollLeft=x;
}
function memoPanel(){
 const kinds={late:'遅刻',advance:'CX',friend:'友人'};
 if(!Object.hasOwn(kinds,kind))kind='late';
 const toggle=`<div class="row between memo-panel-switch"><strong>${memoManage?'トーク履歴':'参加者情報の登録'}</strong>${btn(memoManage?'登録に戻る':'トーク履歴','memoManage')}</div>`;
 if(memoManage)return toggle+seatHistoryPanel();
 return toggle+`<section class="card memo-register-card"><div class="grid">${Object.entries(kinds).map(([k,v])=>btn(v,'kind:'+k,kind===k?'selected':'')).join('')}</div>${kind==='friend'?friendGroupPicker():''}<p class="muted">${kind==='friend'?'グループを選び、参加者を追加・解除して更新。':'登録・解除する参加者を選択し、「ステータスを更新」を押してください。'}</p>${['男','女'].map((sex,i)=>`<label>${sex}性</label><div class="people">${Array.from({length:i?s.config.female:s.config.male},(_,j)=>{const p=`${j+1}${sex}`;return memoPersonButton(p)}).join('')}</div>`).join('')}<p class="memo-selection">${esc(kind==='friend'?(sortFriendGroup(selected).join('・')||'未選択'):(['登録：'+sortFriendGroup(selected.filter(p=>s.status[p]!==kind)).join('・'),'解除：'+sortFriendGroup(selected.filter(p=>s.status[p]===kind)).join('・')].filter(x=>!x.endsWith('：')).join(' ／ ')||'変更なし'))}</p>${btn(kind==='friend'?(editFriend>=0?(selected.length<2?'友人グループを削除':'友人グループを更新'):'友人グループを登録'):'ステータスを更新','register',kind==='friend'&&editFriend>=0&&selected.length<2?'danger wide':'primary wide',kind==='friend'?(editFriend<0?selected.length<2:friendSame(s.friends[editFriend]||[],selected)):selected.length<1)}</section>`;
}
// The compact timer is a read-only mirror, never a second countdown.
function paintTimerReadout(el,readout){
 if(!el)return;
 if(el.textContent!==readout.text)el.textContent=readout.text;
 el.classList.toggle('timer-message',readout.message);
}
function paintTimerText(el,text){if(el&&el.textContent!==text)el.textContent=text}
function showTimerMini(el,visible){
 if(visible){if(el.classList.contains('timer-mini-exit'))el.classList.remove('timer-mini-exit');if(el.hidden)el.hidden=false;return true;}
 if(el.classList.contains('timer-mini-exit'))return true;
 if(!el.hidden&&s.stage==='talkEnd'&&!document.hidden&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  el.classList.add('timer-mini-exit');
  setTimeout(()=>{if(el.classList.contains('timer-mini-exit')){el.hidden=true;el.classList.remove('timer-mini-exit');updateFloatingTimer()}},300);
  return true;
 }
 if(!el.hidden)el.hidden=true;return false;
}
function updateFloatingTimer(){
 const mini=$('floatingTimer'),digits=$('digits'),root=document.documentElement;
 if(!mini)return;
 const active=s.stage==='timer'&&!!current(),enabled=active&&!root.classList.contains('memo-open');
 const memoMini=$('memoMiniTimer');
 const memoVisible=active&&$('memoDialog').hasAttribute('open');
 const memoShown=showTimerMini(memoMini,memoVisible);
 if(memoVisible||!memoShown)memoMini.classList.toggle('critical',memoVisible&&seconds()<=40);
 if(memoVisible){
  const sec=seconds();
  paintTimerText($('memoMiniTimerLabel'),current().label);
  paintTimerReadout($('memoMiniTimerDigits'),timerReadout(sec));
  paintTimerText($('memoMiniTimerState'),s.run===null?'一時停止中':'');
 }
 const viewport=window.visualViewport,offset=noteEditing?0:(viewport?.offsetTop||0);
 const top=offset+(parseFloat(getComputedStyle(mini).top)||0);
 const bottom=offset+(viewport?.height||window.innerHeight);
 const rect=digits?.getBoundingClientRect();
 const visible=!!enabled&&(tab!=='progress'||!rect||rect.bottom<=top||rect.top>=bottom);
 const shown=showTimerMini(mini,visible);
 root.classList.toggle('floating-timer-visible',shown);
 root.classList.toggle('floating-timer-other',shown&&tab!=='progress');
 if(!visible)return;
 const sec=seconds();
 paintTimerText($('floatingTimerLabel'),current().label);
 paintTimerReadout($('floatingTimerDigits'),timerReadout(sec));
 paintTimerText($('floatingTimerState'),s.run===null?'一時停止中':sec===0?(current().key==='memo'?'メモタイム終了':'トークタイム終了'):sec<=40?'残り40秒以内':sec<=60?'残り1分以内':'自動進行中');
 mini.classList.toggle('warn',sec<=60);
 mini.classList.toggle('critical',sec<=40);
 root.style.setProperty('--floating-timer-height',mini.offsetHeight+'px');
}
window.addEventListener('scroll',updateFloatingTimer,{passive:true});
window.addEventListener('resize',updateFloatingTimer,{passive:true});
$('pageScroll')?.addEventListener('scroll',updateFloatingTimer,{passive:true});
// The editing scroller owns scroll events; viewport resize only changes its
// height. Never translate the mini timer in response to visualViewport scroll.
window.visualViewport?.addEventListener('resize',updateFloatingTimer,{passive:true});
function updateTimer(){
 refreshSeatHistory();
 const active=s.stage==='timer',sec=active?seconds():0,critical=active&&sec<=40;
 document.body.classList.toggle('timer-page-warn',active&&sec<=60);
 if(!active||tab!=='progress'||!$('digits')){updateFloatingTimer();return;}
 paintTimerReadout($('digits'),timerReadout(sec));
 $('timer').classList.toggle('warn',sec<=60);
 $('timer').classList.toggle('critical',critical);
 $('bar').style.width=Math.min(100,100*sec/Math.max(1,current().sec))+'%';
 $('timerState').textContent=s.run===null?'一時停止中':sec===0?(current().key==='memo'?'メモタイム終了':'トークタイム終了'):critical?'残り40秒以内':sec<=60?'残り1分以内':'自動進行中';
 const cur=current(),announcements=announcementPair(cur,sec);
 const anchor=captureNoteAnchor($('progressNote'));
 changeAnnouncement($('currentAnnouncement'),announcements.current.key,announcements.current.round);
 changeAnnouncement($('nextAnnouncement'),announcements.next.key,announcements.next.round);
 paintTimerText($('wakeState'),lock?'画面消灯防止：有効':'画面消灯防止：端末設定やブラウザに依存します');
 restoreNoteAnchor(anchor);
 updateFloatingTimer();
}
async function wake(){if(lock||lockPending||s.stage!=='timer'||s.run===null||document.hidden||!navigator.wakeLock)return;lockPending=true;try{lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>{lock=null;updateTimer()});if(s.stage!=='timer'||s.run===null)release()}catch(e){}finally{lockPending=false;updateTimer()}}
function release(){if(lock){lock.release().catch(()=>{});lock=null}}
// Freeze the background while the participant panel owns scrolling.
let memoScrollLock=null;
const memoScroller=()=>$('memoDialogContent');
function lockMemoScroll(){
 if(memoScrollLock)return;
 memoScrollLock={x:window.scrollX,y:window.scrollY};
 document.body.style.setProperty('--memo-scroll-top',`${-memoScrollLock.y}px`);
 document.documentElement.classList.add('memo-open');
 $('appPage').inert=true;
}
// Stop scroll chaining on iOS versions that do not honor overscroll-behavior.
let memoTouchY=0,memoTouchX=0;
document.addEventListener('touchstart',e=>{if(!memoScrollLock)return;memoTouchY=e.touches[0]?.clientY||0;memoTouchX=e.touches[0]?.clientX||0;},{passive:true});
document.addEventListener('touchmove',e=>{
 if(!memoScrollLock||e.touches.length!==1)return;
 const y=e.touches[0].clientY,x=e.touches[0].clientX,dy=y-memoTouchY,dx=x-memoTouchX;memoTouchY=y;memoTouchX=x;
 const sc=memoScroller(),t=e.target;
 if(!sc.contains(t)){if(e.cancelable)e.preventDefault();return}
 let el=t instanceof Element?t:null;
 if(Math.abs(dx)>Math.abs(dy)){
  const h=el?.closest('.seat-history-scroll');if(h&&h.scrollWidth>h.clientWidth+1)return;
 }
 while(el&&sc.contains(el)){
  if(el.scrollHeight>el.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(el).overflowY)){
   if((dy>0&&el.scrollTop>0)||(dy<0&&el.scrollTop+el.clientHeight<el.scrollHeight-1))return;
  }
  if(el===sc)break;el=el.parentElement;
 }
 if(e.cancelable)e.preventDefault();
},{passive:false});
function unlockMemoScroll(){
 if(!memoScrollLock)return;
 const pos=memoScrollLock;memoScrollLock=null;
 $('appPage').inert=false;
 document.documentElement.classList.remove('memo-open');document.body.style.removeProperty('--memo-scroll-top');
 window.scrollTo({top:pos.y,left:pos.x,behavior:'instant'});
}
function openMemo(){
 if(tab!=='progress'||$('memoDialog').hasAttribute('open'))return;
 cancelSeatDrag();stopNoteKeyboardWatch();noteEditing=false;seatMoveMode=false;lateChoice=null;selected=[];editFriend=-1;kind='late';destination=1;memoManage=false;
 render();const d=$('memoDialog');$('memoDialogContent').innerHTML=memoPanel();lockMemoScroll();d.hidden=false;d.setAttribute('open','');updateFloatingTimer();d.classList.add('memo-opening');d.focus({preventScroll:true});setTimeout(()=>d.classList.remove('memo-opening'),340);memoScroller().scrollTop=0;
}
function closeMemo(){
 const d=$('memoDialog');if(!d.hasAttribute('open')||d.classList.contains('memo-closing'))return;
 const finish=()=>{if(d.contains(document.activeElement))document.activeElement.blur();d.removeAttribute('open');d.hidden=true;d.classList.remove('memo-opening');d.classList.remove('memo-closing');selected=[];editFriend=-1;render();unlockMemoScroll();updateFloatingTimer();$('main').querySelector('.memo-edit')?.focus({preventScroll:true});scrollAfterFinalTimer();};
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
 d.classList.add('memo-closing');let done=false;const complete=()=>{if(done)return;done=true;clearTimeout(fallback);d.removeEventListener('animationend',ended);finish();};const ended=e=>{if(e.target===d&&e.animationName==='memoPopOut')complete();};const fallback=setTimeout(complete,320);d.addEventListener('animationend',ended);
}
document.addEventListener('keydown',e=>{const d=$('memoDialog');if(!d.hasAttribute('open'))return;if(e.key==='Escape'){e.preventDefault();closeMemo();return}if(e.key==='Tab'){const items=[...d.querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length);if(!items.length){e.preventDefault();return}const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===d)){e.preventDefault();last.focus({preventScroll:true})}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus({preventScroll:true})}}});
function action(a){if(a==='noteEdit'||a==='noteDone'){setNoteEditing(a==='noteEdit');return}if(a==='memoOpen'){openMemo();return}if(a==='memoClose'){closeMemo();return}if(a==='memoManage'){memoManage=!memoManage;selected=[];editFriend=-1;return}const [op,v,p]=a.split(':');if(op==='seatBlock'){
 if(!seatMoveMode||!['reception','opening'].includes(s.stage)||tab!=='progress')return;
 const n=Number(v);if(!Number.isInteger(n)||n<1||n>Math.max(s.config.male,s.config.female))return;
 if(s.blocked.includes(n))s.blocked=s.blocked.filter(x=>x!==n);
 else{const next=[...s.blocked,n];if(activeSeats(s.config,next).length<4){alert('使用席は4席以上必要です。');return}if(blockedConflict(s.config,s.seats,s.status,next)){alert('遅刻中を含む参加者の割当があるためブロックできません。先に席移動してください。');return}s.blocked=next.sort((a,b)=>a-b)}
 s.config.manual=false;
 s.config.rounds=activeSeats(s.config,s.blocked).length;
 applyRoundTimes();
 save();render();return;
 }const oldStatus={...s.status},oldSeats={...s.seats},oldSelected=[...selected];if(op==='seatMoveMode'){if(tab!=='progress'||s.stage==='prep'||s.finished)return;seatMoveMode=!seatMoveMode;render();return}if(op==='tab'&&v!=='progress'||op==='reset')seatMoveMode=false;if(op==='lateChoice'||op==='lateClose'||op==='lateChange'){if(tab!=='progress')return;if(op==='lateChoice'){if(!['late','arrived','noshow'].includes(s.status[v]))return;lateChoice=lateChoice===v?null:v}else if(op==='lateClose'){lateChoice=null}else{if(p!==lateChoice||!(s.status[p]==='late'?['arrived','noshow'].includes(v):['arrived','noshow'].includes(s.status[p])&&v==='late'))return;if(v==='arrived')recordArrivalRest(p);recordFemaleStatusEvent(p,v);s.status[p]=v;lateChoice=null;save()}render();return}if(op==='tab'||op==='reset')lateChoice=null;if(op==='update'){manualUpdate();return}if(op==='tab'){if(!['progress','schedule','scripts','settings'].includes(v))return;const samePage=tab===v;if(samePage){window.scrollTo({top:0,left:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return}tab=v;if(v!=='progress'){stopNoteKeyboardWatch();noteEditing=false;}if(v==='scripts')scriptFormat=s.config.format;selected=[];editFriend=-1;render();window.scrollTo({top:0,left:0,behavior:'instant'});return}if(op==='scriptFormat'){if(tab!=='scripts'||!Object.hasOwn(workflows,v)||v===scriptFormat)return;const direction=v==='single'?'left':'right';const bar=document.querySelector('.script-format-bar');const wasSticky=bar&&bar.getBoundingClientRect().top<=parseFloat(getComputedStyle(bar).top||0)+1;const outgoing=$('scriptPages')?.querySelector('.script-slide-page:not(.script-outgoing)');scriptFormat=v;render();if(wasSticky){const title=$('main').querySelector('h1');const nextBar=document.querySelector('.script-format-bar');window.scrollTo({top:Math.max(0,title.getBoundingClientRect().bottom+window.scrollY+parseFloat(getComputedStyle(title).marginBottom)-parseFloat(getComputedStyle(nextBar).top||0)),left:0,behavior:'instant'})}else window.scrollTo({top:0,left:0,behavior:'instant'});const pages=$('scriptPages');if(pages&&outgoing&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){outgoing.classList.add('script-outgoing');outgoing.inert=true;outgoing.setAttribute('aria-hidden','true');outgoing.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));pages.append(outgoing);pages.classList.add('slide-'+direction);const clear=()=>{outgoing.remove();pages.classList.remove('slide-'+direction)};outgoing.addEventListener('animationend',clear,{once:true});setTimeout(clear,450)}return}if(op==='format'){if(!['single','multiple'].includes(v)||s.stage==='timer'||s.stage!=='prep'&&!s.finished)return;if(s.config.format!==v){s.config.format=v;s.stage='prep';s.index=0;s.run=null;s.remaining=null;s.finished=false}}else if(op==='parallel'){if(s.stage==='timer')return;s.config.parallel=v==='1';}else if(op==='booth'){if(s.stage==='timer')return;s.config.booth=venues[s.config.venue].booths[v==='1'?1:0]}else if(op==='round'){if(s.stage==='timer')return;s.config.rounds=clamp(rounds()+Number(v),4,12);s.config.manual=true;applyRoundTimes()}else if(op==='next'){if(!workflow().ready)return;if(s.stage==='opening'){if(s.config.talk<=0||s.config.memo<0){alert('タイマー時間は1秒以上に設定してください。');return}if(rounds()<activeSeats(s.config,s.blocked).length&&!confirm('トーク回数が使用席数より少ないですが開始しますか？'))return;s.seatHistory={};s.arrivalRests={};s.memoSeatHistory=null;s.memoArrivalRests=[];s.stage='timer';s.index=0;s.remaining=null;s.holdRemaining=null;s.run=Date.now()+current().sec*1000;wake()}else if(s.stage==='closing'){s.finished=true}else{s.stage=workflow().stages[workflow().stages.indexOf(s.stage)+1]||s.stage}}else if(op==='back'){const prev=workflow().stages[workflow().stages.indexOf(s.stage)-1];if(prev&&prev!=='timer')s.stage=prev}else if(op==='pause'){toggleTimerPause()}else if(op==='adjust'){adjustCountdown(Number(v))}else if(op==='reset'){if(!confirm('進行状況・参加者情報・メモを消去しますか？'))return;stopNoteKeyboardWatch();noteEditing=false;release();const config={...s.config,parallel:false},scripts=s.scripts,singleScripts=s.singleScripts;s={...fresh(),config,scripts,singleScripts,scriptSchema:2,initialScriptVersion:232};if(!s.config.manual)applyRoundTimes();tab='settings';selected=[];editFriend=-1}else if(op==='kind'){if(kind===v)return;kind=v;selected=[];editFriend=-1}else if(op==='friendGroup'){if(kind!=='friend'||memoManage)return;const i=Number(v);if(!Number.isInteger(i)||i< -1||i>=s.friends.length||i===editFriend)return;editFriend=i;selected=i<0?[]:[...s.friends[i]]}else if(op==='person'){selected=selected.includes(v)?selected.filter(x=>x!==v):kind==='seat'?[v]:[...selected,v]}else if(op==='dest'){destination=Number(v)}else if(op==='register'){if(kind==='friend'){friendSubmit();return}else if(kind==='seat'){if(selected.length!==1)return;s.seats[selected[0]]=destination}else{let conflict=selected.some(p=>s.status[p]&&s.status[p]!==kind);if(conflict&&!confirm('登録済みの出欠ステータスを上書きしますか？'))return;selected.forEach(p=>{if(['late','advance'].includes(kind)&&s.status[p]===kind)delete s.status[p];else s.status[p]=kind})}selected=[];editFriend=-1}else if(op==='status'){if(v==='delete')delete s.status[p];else s.status[p]=v}else if(op==='seatDelete'){if(!seatMoveMode||tab!=='progress'||!Object.hasOwn(s.seats,v))return;const plan=seatResetPlan(s.config,s.seats,v,s.status);if(plan.restored.length>1&&!confirm(plan.restored.join('・')+' を元の席に戻し、席移動メモを削除しますか？'))return;s.seats=plan.next}if(blockedConflict(s.config,s.seats,s.status,s.blocked)){s.status=oldStatus;s.seats=oldSeats;if(op==='register')selected=oldSelected;alert('ブロック席に参加者が割り当てられるため変更できません。先にブロックを解除してください。');return}save();render();if(op==='reset'||(['next','back'].includes(op)&&tab==='progress')){const smoothStart=op==='next'&&s.stage==='timer'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;window.scrollTo({top:0,left:0,behavior:smoothStart?'smooth':'instant'})}}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-act]');if(b){const a=b.dataset.act;if($('memoDialog').classList.contains('memo-closing'))return;if(tick()&&['pause','adjust'].includes(a.split(':')[0])){render();return}action(a);if($('memoDialog').hasAttribute('open')&&b.closest('#memoDialogContent')){const sc=memoScroller(),pos=sc.scrollTop;sc.innerHTML=memoPanel();sc.scrollTop=(a==='memoManage')?0:pos}}});function refreshScriptPreviews(key){
 const conditional=Object.hasOwn(conditionalLabels,key);
 document.querySelectorAll('#scriptPages .script-slide-page:not(.script-outgoing) [data-script-preview]').forEach(output=>{
  const previewKey=output.dataset.scriptPreview;
  if(conditional||previewKey===key)output.innerHTML=script(previewKey,0,scriptFormat);
 });
}
document.addEventListener('input',e=>{if(e.target.id==='progressNote'){s.note=e.target.value;save()}if(e.target.dataset.script){scriptStore(scriptFormat)[e.target.dataset.script]=e.target.value;save();refreshScriptPreviews(e.target.dataset.script)}});document.addEventListener('change',e=>{const k=e.target.dataset.field;if(!k||s.stage==='timer')return;const v=e.target.value;if(k==='venue'){if(Object.hasOwn(venues,v)&&v!==s.config.venue){s.config.venue=v;s.config.booth=v==='yurakucho'?'青ブース':venues[v].booths[0]}}else if(k==='eventHour'){s.config.eventHour=clamp(v,0,23)}else if(k==='eventMinute'){s.config.eventMinute=[0,10,20,30,40,50].includes(Number(v))?Number(v):0}else if(k==='male'||k==='female'){const count=clamp(v,4,12);if(count!==s.config[k]){if(s.blocked.length&&!confirm('人数を変更すると席のブロックを解除します。よろしいですか？')){render();return}s.blocked=[];s.config[k]=count;s.config.manual=false;s.config.rounds=clamp(Math.max(s.config.male,s.config.female),4,12);applyRoundTimes()}}else if(k==='talk'||k==='memo'){if(durationOptions(k).includes(Number(v)))s.config[k]=Number(v)}save();render()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(tick())render();updateTimer();wake()}});setInterval(()=>{if(tick()){if(tab==='progress'||tab==='schedule'||tab==='settings')render();else updateTimer()}else updateTimer()},200);if(s.stage==='timer'){tab='progress';tick()}render();wake();

// A focus loss also closes the editor for keyboards/browser modes which do not
// produce visual viewport resize events. Delay until the current tap completes.
window.visualViewport?.addEventListener('resize',checkNoteKeyboard);
window.visualViewport?.addEventListener('scroll',noteViewportScroll,{passive:true});
window.addEventListener('scroll',noteViewportScroll,{passive:true});
document.addEventListener('touchmove',noteUserScroll,{passive:true});
document.addEventListener('wheel',noteUserScroll,{passive:true});
window.addEventListener('resize',checkNoteKeyboard);
document.addEventListener('focusin',e=>{if(e.target.id==='progressNote'){clearTimeout(noteBlurTimer);noteBlurTimer=0;checkNoteKeyboard()}});
document.addEventListener('focusout',e=>{
 if(e.target.id!=='progressNote'||!noteEditing)return;
 clearTimeout(noteBlurTimer);
 const session=noteKeyboardSession;
 noteBlurTimer=setTimeout(()=>{
  noteBlurTimer=0;
  if(noteEditing&&tab==='progress'&&noteKeyboardSession===session&&!session?.closing&&document.activeElement?.id!=='progressNote')setNoteEditing(false,false);
 },160);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.id==='progressNote'&&noteEditing){e.preventDefault();setNoteEditing(false)}});

// Keep the bottom navigation out of the iPhone software keyboard area.
// Focus is a fallback for standalone Safari, where viewport events can arrive late.
(function keyboardNavigation(){
  const root=document.documentElement, vv=window.visualViewport;
  let blurTimer=0;
  function editing(){const el=document.activeElement;return !!el&&(el.matches('textarea, input:not([type=button]):not([type=checkbox]):not([type=radio]):not([type=submit]), [contenteditable=true]'))&&!el.disabled&&!el.readOnly;}
  function update(){const covered=!!vv&&vv.scale<=1.05&&window.innerHeight-vv.height>120;root.classList.toggle('keyboard-open',editing()||covered);}
  document.addEventListener('focusin',()=>{clearTimeout(blurTimer);update()});
  document.addEventListener('focusout',()=>{clearTimeout(blurTimer);blurTimer=setTimeout(update,350)});
  if(vv){vv.addEventListener('resize',update);vv.addEventListener('scroll',update)}
  window.addEventListener('resize',update);
  document.addEventListener('visibilitychange',update);
  update();
})();

let registration=null, updating=false, updateReady=false;
function reloadUpdated(){if(s.stage==='timer')return;save();const u=new URL('./',location.href);u.searchParams.set('refresh',Date.now());location.replace(u.href)}
async function manualUpdate(){if(s.stage==='timer'||updating)return;if(!navigator.onLine){alert('インターネットに接続してください。');return}updating=true;const status=$('updateStatus');if(status)status.textContent='更新を確認中…';try{if(registration){await registration.update();if(registration.waiting)registration.waiting.postMessage('SKIP_WAITING');const worker=registration.installing||registration.waiting;if(worker&&worker.state!=='activated'){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('timeout')),20000);const check=()=>{if(['activated','redundant'].includes(worker.state)){clearTimeout(timer);worker.removeEventListener('statechange',check);worker.state==='activated'?resolve():reject(new Error('install'))}};worker.addEventListener('statechange',check);check()})}}reloadUpdated()}catch(e){if(status)status.textContent='更新できませんでした。通信状態を確認して再試行してください。';updating=false}}
if('serviceWorker'in navigator&&location.protocol!=='file:'){
 const hadController=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadController){updateReady=true;if(!updating&&s.stage!=='timer'&&!$('memoDialog').hasAttribute('open')&&!$('handoffDialog')?.open&&!location.hash.startsWith('#handoff=')&&!document.activeElement?.matches('input,textarea,select'))reloadUpdated()}});
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{registration=r;return r.update()}).catch(()=>{});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&registration){if(updateReady&&s.stage!=='timer'&&!$('memoDialog').hasAttribute('open')&&!$('handoffDialog')?.open&&!location.hash.startsWith('#handoff=')&&!document.activeElement?.matches('input,textarea,select'))reloadUpdated();else registration.update().catch(()=>{})}});
}

// Copy the literal template token, without changing any script text.
(function variableClipboard(){
 let toastTimer;
 function notify(message){
  let el=document.getElementById('variableCopyToast');
  if(!el){el=document.createElement('div');el.id='variableCopyToast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.append(el)}
  clearTimeout(toastTimer);el.textContent=message;el.classList.add('visible');toastTimer=setTimeout(()=>el.classList.remove('visible'),1500);
 }
 function legacyCopy(value){
  const active=document.activeElement,selection=window.getSelection(),ranges=[];
  if(selection)for(let i=0;i<selection.rangeCount;i++)ranges.push(selection.getRangeAt(i).cloneRange());
  const field=document.createElement('textarea');field.value=value;field.readOnly=true;field.style.cssText='position:fixed;top:0;left:0;opacity:0;pointer-events:none;font-size:16px';document.body.append(field);
  let ok=false;try{field.focus({preventScroll:true});field.select();field.setSelectionRange(0,value.length);ok=document.execCommand('copy')}catch(e){}finally{field.remove();if(active instanceof HTMLElement)active.focus({preventScroll:true});if(selection){selection.removeAllRanges();ranges.forEach(r=>selection.addRange(r))}}return ok;
 }
 async function copy(el){
  const key=el.dataset.copyVariable;if(!/^[a-z_]+$/.test(key))return;const value='{{'+key+'}}';
  let ok=false;try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);ok=true}else ok=legacyCopy(value)}catch(e){ok=legacyCopy(value)}
  notify(ok?value+' をコピーしました':'コピーできませんでした。変数名を長押ししてコピーしてください。');
 }
 document.addEventListener('click',e=>{const el=e.target.closest('[data-copy-variable]');if(el&&!el.closest('.script-outgoing'))copy(el)});
 document.addEventListener('keydown',e=>{const el=e.target.closest('[data-copy-variable]');if(el&&!el.closest('.script-outgoing')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();copy(el)}});
})();
