import { istToday, type Category, type Transaction } from './ledger';

/* Words people type for a purchase, grouped by the kind of spend. They only ORDER your own categories
 * (nothing new is created) so the likely one comes first; your past choices outweigh this list.
 * Each entry: [categories it points at, comma-separated aliases, categories it prefers among those]. */
type Concept=[RegExp,string,RegExp?];
const EAT=/dine|restaurant|breakfast|lunch|dinner|snack|canteen|cafe/i,GROCERY=/^grocery/i;
const CONCEPTS:Concept[]=[
  [EAT,'tea,chai,cutting,cutting chai,masala chai,coffee,filter coffee,cold coffee,cappuccino,latte,espresso,biscuit,bun,bun maska,rusk,samosa,kachori,pakoda,pakora,bajji,bonda,vada,vada pav,dabeli,pav bhaji,misal,bhel,sev puri,pani puri,panipuri,golgappa,gol gappa,puchka,chaat,dahi puri,papdi chaat,aloo tikki,momos,momo,dimsum,maggi,noodles,chowmein,hakka noodles,fried rice,manchurian,spring roll,roll,rolls,kathi roll,frankie,shawarma,sandwich,burger,pizza,fries,nachos,pastry,cake,brownie,donut,doughnut,cookie,ice cream,icecream,gelato,kulfi,falooda,sweets,mithai,jalebi,laddu,gulab jamun,rasgulla,snacks,snack,vending,vending machine,cold drink,soft drink,coke,pepsi,sprite,thums up,red bull,chips,kurkure,street food,tapri,bakery',/dine|snack/i],
  [EAT,'poha,upma,idli,idly,dosa,masala dosa,uttapam,pongal,paratha,parantha,aloo paratha,puri bhaji,chole bhature,breakfast,omelette,omelet,bread omelette,anda bhurji,toast,sheera,khichdi',/breakfast/i],
  [EAT,'lunch,dinner,meal,meals,thali,biryani,pulao,curd rice,dal rice,rajma chawal,chole chawal,roti,chapati,naan,curry,paneer tikka,chicken,mutton,fish,kebab,tandoori,mess,canteen,tiffin,dabba,dhaba,restaurant,hotel,cafe,food court,buffet,party,treat,team lunch',/lunch|restaurant/i],
  [/dine|online|restaurant/i,'swiggy,zomato,eatsure,box8,faasos,behrouz,ovenstory,dominos,domino,pizza hut,mcdonalds,mcdonald,mcd,kfc,burger king,subway,starbucks,ccd,cafe coffee day,chai point,chaayos,third wave,blue tokai,haldiram,haldirams,bikanervala,wow momo,taco bell,dunkin,baskin robbins,keventers,theobroma,food delivery,online order'],
  [/grocer|kirana|provision|supermarket/i,'grocery,groceries,kirana,provision,provisions,general store,supermarket,dmart,d mart,big bazaar,reliance fresh,reliance smart,ratnadeep,spar,star bazaar,nature basket,bigbasket,big basket,bb daily,bbnow,blinkit,zepto,instamart,swiggy instamart,jiomart,amazon fresh,flipkart minutes,atta,flour,rice,chawal,dal,daal,pulses,rajma,chana,oil,cooking oil,ghee,sugar,salt,jaggery,gud,masala,spices,haldi,tea powder,coffee powder,namkeen,ration',GROCERY],
  [/grocer|vegetable|sabzi/i,'vegetables,vegetable,veggies,sabzi,sabji,tarkari,tomato,tamatar,onion,pyaz,potato,bhindi,palak,spinach,methi,coriander,dhaniya,chilli,mirchi,ginger,adrak,garlic,lehsun,carrot,cabbage,cauliflower,gobi,beans,peas,matar,cucumber,mushroom,capsicum,brinjal,baingan,lauki,karela',GROCERY],
  [/fruit/i,'fruit,fruits,banana,kela,apple,seb,mango,aam,papaya,papita,grapes,angoor,orange,santra,mosambi,pomegranate,anar,watermelon,tarbooz,muskmelon,guava,amrood,pineapple,kiwi,strawberry,berries,chikoo,sapota,pear,plum,litchi,dates,khajur,coconut,nariyal,fruit salad'],
  [/grocer|dairy|milk/i,'milk,doodh,curd,dahi,buttermilk,chaas,butter,cheese,amul milk,amul butter,nandini,heritage,akshayakalpa,milky mist,mother dairy,bread,brown bread',GROCERY],
  [/paneer/i,'paneer,cottage cheese,tofu,soya chunks'],
  [/egg/i,'egg,eggs,anda,ande,boiled egg'],
  [/whey|protein|supplement/i,'whey,whey protein,isolate,protein powder,creatine,bcaa,eaa,glutamine,pre workout,preworkout,mass gainer,gainer,muscleblaze,muscle blaze,optimum nutrition,myprotein,avvatar,nakpro,asitis,protein bar,yoga bar,ritebite,max protein,peanut butter,pintola,multivitamin,omega 3,ashwagandha,supplement,supplements',/whey/i],
  [/shake|amul|protein/i,'amul shake,amul protein,amul high protein,protein shake,protein milk,high protein milk,shake,shakes,protein drink,milkshake',/amul|shake/i],
  [/oats|protein/i,'oats,rolled oats,steel cut oats,instant oats,muesli,granola,true elements,quaker,overnight oats',/oats/i],
  [/lassi|supplement/i,'lassi,sweet lassi,mango lassi',/lassi/i],
  [/juice/i,'juice,fresh juice,sugarcane,ganne ka ras,coconut water,nariyal pani,nimbu pani,lemonade,lemon soda,shikanji,smoothie,mocktail,jaljeera'],
  [/gym|fitness/i,'gym,gym fee,gym membership,cult,cultfit,cult fit,membership,trainer,personal trainer,pt session,yoga,zumba,crossfit,workout,fitness,pilates',/gym/i],
  [/cricket|match|turf|ground/i,'cricket,match,matches,match fee,turf,turf booking,box cricket,ground,ground fee,ground booking,umpire,cricket ball,leather ball,tennis ball,season ball,bat,cricket bat,pads,thigh guard,gloves,batting gloves,jersey,cricket kit,kit bag,tournament,entry fee,playo,hudle',/cricket|match/i],
  [/nets|cricket/i,'nets,net practice,net session,practice nets,nets fee',/nets/i],
  [/bowling|cricket/i,'bowling machine,machine session,bowling',/bowling/i],
  [/badminton/i,'badminton,shuttle,shuttles,shuttlecock,feather shuttle,nylon shuttle,court,court booking,court fee,racket,racquet,yonex,li ning,smash,restring,grip'],
  [/\bsports?\b/i,'football,futsal,swimming,swimming pool,pool,tennis,table tennis,squash,pickleball,cycling,cycle,trek,trekking,hiking,running,marathon,decathlon,sports,sports shoes'],
  [/petrol|fuel/i,'petrol,diesel,fuel,cng,petrol pump,fuel station,hp petrol,hpcl,bpcl,iocl,indian oil,indianoil,bharat petroleum,shell,nayara,essar,jio bp'],
  [/scooty|bike|vehicle/i,'bike,scooty,scooter,activa,bike service,scooty service,service,servicing,mechanic,garage,puncture,tyre,tire,tube,engine oil,oil change,chain,chain lube,brake,brake pads,clutch,battery,spare,spares,spare parts,bike wash,car wash,wash,helmet,polish,puc,pollution check,emission test,ola electric,ather',/scooty|bike/i],
  [/transport|commute|cab|taxi|metro|conveyance/i,'auto,auto rickshaw,rickshaw,uber,ola,rapido,namma yatri,blusmart,cab,taxi,metro,namma metro,metro card,bus,bus pass,bmtc,ksrtc,volvo,local train,parking,parking fee,toll,fastag,bike taxi'],
  [/flight|travel|trip|holiday/i,'flight,flights,flight ticket,air ticket,airfare,airline,indigo,air india,akasa,spicejet,vistara,airport,makemytrip,mmt,goibibo,ixigo,cleartrip,easemytrip,irctc,train,train ticket,tatkal,bus ticket,redbus,trip,travel,hotel booking,hotel stay,oyo,airbnb,holiday,vacation,home trip,ticket home',/flight/i],
  [/saloon|salon|groom|barber|beauty|parlou?r/i,'barber,salon,saloon,haircut,hair cut,hair,shave,shaving,beard,beard trim,trim,trimming,hair colour,hair color,hair spa,head massage,massage,spa,facial,cleanup,parlour,parlor,beauty,waxing,threading,manicure,pedicure,grooming,naturals,green trends,lakme salon,looks salon,jawed habib'],
  [/toiletr|household|personal care|cleaning/i,'soap,body wash,shampoo,conditioner,hair oil,toothpaste,toothbrush,colgate,sensodyne,dettol,lifebuoy,dove,head and shoulders,face wash,facewash,moisturiser,moisturizer,lotion,sunscreen,lip balm,deodorant,deo,perfume,razor,blade,gillette,shaving cream,trimmer,tissue,tissues,toilet paper,wet wipes,sanitary,sanitary pads,diapers,detergent,washing powder,surf excel,ariel,tide,rin,vim,dishwash,dish soap,harpic,lizol,floor cleaner,phenyl,toilet cleaner,scrub,scrubber,sponge,garbage bags,dustbin bags,mosquito,mosquito repellent,good knight,all out,odomos,room freshener,air freshener,odonil'],
  [/medic|health|doctor|pharma|hospital/i,'medicine,medicines,meds,tablet,tablets,capsule,syrup,ointment,pharmacy,chemist,medical,medical store,apollo,apollo pharmacy,medplus,1mg,tata 1mg,pharmeasy,netmeds,wellness forever,doctor,dr,clinic,hospital,consultation,opd,checkup,check up,health checkup,blood test,lab test,lab,diagnostic,diagnostics,thyrocare,metropolis,lal path,dentist,dental,teeth cleaning,physio,physiotherapy,eye test,optician,spectacles,specs,lenses,contact lens,vaccine,vaccination,injection,bandage,first aid,practo',/health/i],
  [/rent|maid|cook|housing/i,'rent,house rent,room rent,flat rent,pg,pg rent,hostel,hostel fee,landlord,maid,bai,house help,househelp,cook,cooking,khana,cook salary,maid salary,cleaning lady,cleaner,servant,nanny',/rent|maid|cook/i],
  [/electric|utility|power/i,'electricity,electric bill,electricity bill,current bill,power bill,light bill,bescom,mseb,mahadiscom,tneb,tangedco,tata power,adani electricity,bses,cesc,uppcl,pspcl,prepaid meter,meter recharge'],
  [/maint|society|flat|water/i,'maintenance,society,society maintenance,association,apartment,mygate,nobrokerhood,adda,lift,security,watchman,water tanker,tanker,water bill,water can,water cans,bisleri,kinley,drinking water,bwssb',/flat/i],
  [/wi-?fi|internet|broadband/i,'wifi,wi fi,internet,broadband,fiber,fibre,act fibernet,airtel xstream,xstream,jio fiber,jiofiber,jio airfiber,airfiber,hathway,excitel,you broadband,tikona,router,internet bill'],
  [/\bgas\b|lpg|cylinder/i,'gas,lpg,cylinder,gas cylinder,gas refill,indane,bharat gas,hp gas,piped gas,png,gail,megha gas,gas bill'],
  [/mobile|recharge|phone/i,'recharge,mobile recharge,phone recharge,prepaid,postpaid,mobile bill,phone bill,jio,airtel,vi,vodafone,idea,bsnl,data pack,data booster,talktime,sim,sim card,esim'],
  [/\bai\b|technology|software|tech/i,'chatgpt,chat gpt,gpt,gpt plus,openai,claude,claude pro,anthropic,cursor,copilot,github,gemini,gemini advanced,perplexity,midjourney,notion,figma,canva,vercel,netlify,aws,amazon web services,google cloud,gcp,azure,digitalocean,domain,hosting,godaddy,namecheap,hostinger,cloudflare,icloud,google one,dropbox,app store,play store,software,saas,api,api credits,codex,replit,lovable'],
  [/entertain|ott|movie|leisure/i,'netflix,prime video,amazon prime,hotstar,jiohotstar,jiocinema,disney,sonyliv,zee5,spotify,youtube premium,apple music,gaana,wynk,audible,kindle unlimited,movie,movies,cinema,film,pvr,inox,cinepolis,bookmyshow,district,concert,event,show,standup,comedy show,game,gaming,steam,playstation,xbox,arcade,club,pub,bar,beer'],
  [/furniture|appliance|electronic|gadget|decor/i,'furniture,sofa,bed,cot,mattress,pillow,bedsheet,bed sheet,blanket,quilt,razai,curtain,curtains,chair,table,desk,study table,shelf,rack,wardrobe,almirah,shoe rack,ikea,pepperfry,urban ladder,wakefit,sleepwell,duroflex,home centre,utensils,cooker,pressure cooker,tawa,kadai,bucket,mug,bottle,water bottle,flask,lunch box,fan,cooler,iron,kettle,induction,mixer,grinder,mixie,fridge,refrigerator,washing machine,tv,television,microwave,lamp,bulb,led,tubelight,extension board,inverter,purifier,water purifier,doormat,home decor,plant,plants'],
  [/electronic|gadget|furniture/i,'laptop,macbook,iphone,smartphone,ipad,charger,cable,usb,type c,adapter,power bank,earphones,earbuds,headphones,airpods,boat,jbl,speaker,mouse,keyboard,monitor,ssd,pendrive,hard disk,smartwatch,screen guard,tempered glass,phone cover,back cover,croma,reliance digital,vijay sales'],
  [/shopping|misc/i,'amazon,flipkart,myntra,ajio,meesho,nykaa,tata cliq,snapdeal,firstcry,lenskart,shopping,online shopping,delivery charge',/shopping/i],
  [/cloth|apparel|fashion|shopping|misc/i,'clothes,clothing,shirt,tshirt,t shirt,jeans,trousers,pant,pants,kurta,shorts,track pants,innerwear,undergarments,socks,jacket,hoodie,sweater,sweatshirt,shoes,sneakers,slippers,chappal,flip flops,sandals,watch,belt,wallet,bag,backpack,cap,sunglasses,tailor,stitching,alteration,zudio,max fashion,westside,pantaloons,uniqlo',/cloth|apparel|fashion/i],
  [/laundry|dhobi|misc/i,'laundry,dhobi,ironing,istri,clothes press,dry clean,dry cleaning,washing clothes,uclean'],
  [/repair/i,'repair,repairs,plumber,electrician,carpenter,fix,fixing,mobile repair,laptop repair,screen replacement,duplicate key,locksmith,cobbler,shoe repair,watch repair,urban company,service charge'],
  [/gift|festival|occasion|pooja|donation/i,'gift,gifts,present,birthday,bday,birthday gift,anniversary,wedding,marriage,shaadi,shagun,festival,diwali,deepavali,holi,rakhi,raksha bandhan,bhai dooj,chhath,durga puja,ganesh,eid,christmas,new year,puja,pooja,temple,mandir,church,gurudwara,prasad,donation,charity,offering,dakshina,chadhava,flowers,bouquet,greeting card,crackers,diya,rangoli'],
  [/family|parents|home support/i,'home,ghar,family,parents,mummy,mumma,maa,mom,mother,papa,dad,father,brother,sister,behen,send home,sent home,home transfer,ghar paisa'],
  [/\bemi\b|loan/i,'emi,emis,loan,loan emi,installment,instalment,bajaj finserv,bajaj finance,home credit,zestmoney,simpl,lazypay,student loan,education loan,personal loan,no cost emi,credit card emi'],
  [/student/i,'student loan,education loan,edu loan'],
  [/insurance/i,'insurance,premium,policy,lic,term plan,term insurance,health insurance,mediclaim,star health,hdfc ergo,icici lombard,acko,digit,tata aig,max life,policybazaar,car insurance,bike insurance,insurance renewal'],
  [/\brd\b|recurring/i,'rd,recurring,recurring deposit,rd installment'],
  [/sip|invest|mutual|\bmf\b|stock/i,'sip,mutual fund,mutual funds,mf,groww,zerodha,kite,coin,kuvera,paytm money,et money,etmoney,index fund,nifty,sensex,stocks,shares,equity,investment,invest,smallcase,ipo,gold,sgb,digital gold,etf',/^sip$/i],
  [/emergency/i,'emergency,emergency fund,buffer,liquid fund,rainy day'],
  [/salary/i,'salary,sal,payroll,wages,stipend,pay day,monthly pay'],
  [/freelance|consult/i,'freelance,freelancing,client,client payment,project,consulting,consultancy,gig,invoice,upwork,fiverr,toptal,contract,retainer,design work,dev work'],
  [/sales|business/i,'sales,sale,sold,customer,customer payment,order payment,shop sales,store sales,business,revenue,booking amount,advance'],
  [/supplies/i,'supplies,stock purchase,inventory,raw material,packaging,wholesale'],
  [/fees/i,'fee,fees,registration,license,licence,gst filing,ca fees,commission,platform fee'],
  [/interest/i,'interest,fd interest,savings interest,interest credit,dividend,bond interest'],
  [/cashback|reward/i,'cashback,cash back,reward,rewards,points,scratch card,referral,referral bonus,bonus,voucher'],
  [/misc/i,'misc,miscellaneous,other,others,random,unknown,cash withdrawal,atm'],
];
/** Words that say nothing about the purchase: shop names, honorifics, company suffixes. */
const GENERIC=new Set('shop,store,stores,stall,wala,wale,wali,near,corner,center,centre,new,old,the,and,for,from,with,bhai,bhaiya,anna,uncle,aunty,ji,payment,paid,pay,upi,bill,sms,india,pvt,ltd,limited,private,enterprises,traders,company'.split(','));
const ALIASES=CONCEPTS.flatMap(([,words],i)=>words.split(',').map(w=>({w:w.trim(),i}))),WORDS=new Set(ALIASES.map(a=>a.w));
const norm=(s:string)=>s.toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();

function conceptsIn(q:string){
  const padded=` ${q} `,tokens=q.split(' ').filter(k=>k&&!GENERIC.has(k)),hits=new Set<number>();
  // Only the word still being typed may be a prefix ("barb" → barber), and only if it isn't already a full alias ("chai" ≠ chain).
  const last=q.split(' ').at(-1)||'',typing=last.length>=4&&!WORDS.has(last)&&!GENERIC.has(last)?last:'';
  for(const {w,i} of ALIASES){
    if(w.includes(' ')){if(padded.includes(` ${w} `))hits.add(i);continue;}
    if(tokens.some(k=>k===w||w.length>=4&&(k===w+'s'||k===w+'es'))||typing&&w.startsWith(typing))hits.add(i);
  }
  return hits;
}
const fits=(kind:string,group:string)=>kind==='savings'?group==='Savings':kind==='income'?group==='Income':!['Savings','Income'].includes(group);

/** Your categories for this type of entry, most likely first, from what you typed in Paid to and What for. */
export function rankCategories(text:string,kind:string,categories:Category[],transactions:Transaction[],today=istToday()){
  const pool=categories.filter(c=>fits(kind,c.group)),q=norm(text),score=new Map(pool.map(c=>[c.name,0]));
  const add=(name:string,n:number)=>{if(score.has(name))score.set(name,score.get(name)!+n);};
  if(q){
    for(const i of conceptsIn(q)){const [match,,prefer]=CONCEPTS[i];for(const c of pool)if(match.test(c.name))add(c.name,prefer?.test(c.name)?15:10);}
    // Your entries outweigh the list: two past choices for the same words beat any alias.
    const words=new Set(q.split(' ').filter(k=>k.length>=3&&!GENERIC.has(k)));
    for(const t of transactions){
      if(t.deleted||!t.category)continue;
      const d=norm(`${t.description} ${t.item||''}`);let n=norm(t.description)===q?15:0;
      for(const k of new Set(d.split(' ')))if(words.has(k))n+=8;
      if(n)add(t.category,n);
    }
  }
  const from=new Date(today+'T12:00:00Z');from.setUTCDate(from.getUTCDate()-90);const cut=from.toISOString().slice(0,10),used:Record<string,number>={};
  for(const t of transactions)if(!t.deleted&&t.category&&t.date>=cut)used[t.category]=(used[t.category]||0)+1;
  return pool.map(c=>({name:c.name,score:score.get(c.name)!+Math.min(3,(used[c.name]||0)*0.3)})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}
/** The category to pre-select: only a clear winner, never a coin toss between two equal matches. */
export function confidentTop(ranked:{name:string;score:number}[]){
  const [a,b]=ranked;return a&&a.score>=6&&(!b||a.score-b.score>=1)?a.name:undefined;
}
/** Your repeat purchases from the last 60 days (same payee, item and category), most frequent first, with the latest amount. */
export function recentCombos(transactions:Transaction[],today=istToday(),limit=6){
  const from=new Date(today+'T12:00:00Z');from.setUTCDate(from.getUTCDate()-60);const cut=from.toISOString().slice(0,10);
  const combos=new Map<string,{description:string;item:string;category:string;account:string;amount:number;count:number;date:string}>();
  for(const t of transactions){
    if(t.deleted||t.kind!=='expense'||!t.category||t.date<cut||t.splitCount>1)continue;
    const key=`${norm(t.description)}|${norm(t.item||'')}|${t.category}`,c=combos.get(key);
    if(!c)combos.set(key,{description:t.description.trim(),item:(t.item||'').trim(),category:t.category,account:t.account,amount:t.amount,count:1,date:t.date});
    else{c.count++;if(t.date>=c.date)Object.assign(c,{date:t.date,amount:t.amount,account:t.account});}
  }
  return [...combos.values()].sort((a,b)=>b.count-a.count||b.date.localeCompare(a.date)).slice(0,limit);
}
/** Most frequent distinct values, for the Paid to / What for suggestions. */
export function frequent(values:string[],limit=60){
  const counts=new Map<string,{v:string;n:number}>();
  for(const v of values){const k=v.trim().toLowerCase();if(!k)continue;const c=counts.get(k);if(c)c.n++;else counts.set(k,{v:v.trim(),n:1});}
  return [...counts.values()].sort((a,b)=>b.n-a.n).slice(0,limit).map(c=>c.v);
}
