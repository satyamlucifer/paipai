import type { TextItem } from '../../src/imports/cas';

// A made-up CDSL CAS laid out like the real one (from a masked layout): text pieces at their PDF positions, y up the page.
// Names, ISINs, accounts and amounts are invented.
export type Line=[number,...[number,string][]];
export const page=(...lines:Line[]):TextItem[]=>lines.flatMap(([y,...items])=>items.map(([x,str])=>({str,x,y})));
const HEAD='Central Depository Services (India) Limited';
const holdingHeader:Line[]=[[238,[485,'Market']],[234,[385,'Pledge']],[230,[251,'Current'],[300,'Frozen'],[340,'Pledge'],[486,'Price /']],
  [224,[51,'ISIN'],[152,'Security'],[387,'Setup'],[432,'Free Bal'],[533,'Value (`)']],[220,[260,'Bal'],[308,'Bal'],[348,'Bal'],[490,'Face']],[212,[488,'Value']]];
const shift=(lines:Line[],dy:number)=>lines.map(([y,...items])=>[y+dy,...items] as Line);

export const summary=page([808,[209,HEAD],[209,'सेंट्रल डिपॉजिटरी']],[746,[86,'CONSOLIDATED ACCOUNT STATEMENT (CAS) FOR SECURITIES HELD IN DEMAT']],
  [618,[236,'CDSL Demat Accounts'],[400,'28,358.29']],[596,[244,'Mutual Fund Folios']],[594,[404,'5,639.26']],[564,[235,'Total Portfolio Value'],[397,'33,997.55']]);
export const acme=page([808,[209,HEAD]],
  [608,[20,'DP Name :'],[70,'ACME BROKING LIMITED'],[78,'ACME BROKING LIMITED'],[400,'BO ID :'],[435,'1208160012345678'],[436,'1208160012345678']],
  [570,[100,'STATEMENT OF TRANSACTIONS FOR THE PERIOD FROM 01-09-2026 TO 30-09-2026']],
  [544,[22,'INE000A01011'],[101,'ALPHA INDUSTRIES - EQUITY'],[316,'12-09-2026'],[383,'5.000'],[420,'5.000'],[484,'--'],[508,'10.000'],[573,'0']],
  [504,[201,'30-09-2026'],[201,'HOLDING STATEMENT AS ON 30-09-2026']],
  ...shift(holdingHeader,260),
  [466,[102,'ALPHA INDUSTRIES LIMITED -']],[460,[22,'INE000A01011'],[271,'10.000'],[327,'--'],[367,'--'],[417,'--'],[451,'10.000'],[485,'1,234.5000'],[540,'12,345.00']],[456,[102,'EQUITY SHARES']],
  [432,[102,'BETA BANK LIMITED#NEW EQUITY']],[426,[84,'$$']],[424,[22,'INE000B01019'],[102,'SHARES WITH FACE VALUE RS.'],[271,'25.000'],[327,'--'],[351,'5.000'],[417,'--'],[451,'20.000'],[495,'99.9500'],[543,'2,498.75']],[416,[102,'2/-']],
  [392,[102,'GAMMA MUTUAL FUND - GAMMA']],[386,[102,'FLEXI CAP FUND DIRECT PLAN']],[382,[22,'INF000C01AB1'],[260,'150.250'],[327,'--'],[367,'--'],[417,'--'],[440,'150.250'],[490,'80.1234'],[538,'12,038.54']],[376,[102,'GROWTH']],
  [340,[166,'HOLDING STATEMENT AS ON 30-09-2026 (Other Details)'],[269,'30-09-2026']],
  [296,[22,'INE000B01019'],[97,'BETA BANK LIMITED #'],[248,'01-01-2026'],[446,'5.000'],[501,'5.000'],[556,'5.000']],
  [224,[23,'Portfolio Value ` 26,882.29 as on 30-09-2026']],
  [200,[20,'DP Name :'],[70,'OMEGA SECURITIES PRIVATE LIMITED'],[78,'OMEGA SECURITIES PRIVATE LIMITED'],[400,'BO ID :'],[435,'1203320087654321']],
  [162,[100,'STATEMENT OF TRANSACTIONS FOR THE PERIOD FROM 01-09-2026 TO 30-09-2026']],[132,[225,'No Transaction during the period']],[114,[277,'Nil Holding']],
  [16,[500,'Page 3 of 5']]);
export const delta=page([808,[209,HEAD]],
  [608,[20,'DP Name :'],[70,'DELTA CAPITAL LIMITED'],[400,'BO ID :'],[435,'1201090011112222']],
  [504,[201,'HOLDING STATEMENT AS ON 30-09-2026']],...shift(holdingHeader,260),
  [466,[102,'DELTA POWER LIMITED - EQUITY']],[460,[22,'INE000D01015'],[271,'3.000'],[327,'--'],[367,'--'],[417,'--'],[451,'3.000'],[485,'450.0000'],[550,'1,350.00']],[456,[102,'SHARES']],
  [16,[500,'Page 4 of 5']]);
export const deltaMore=page([808,[209,HEAD]],...shift(holdingHeader,400),
  [588,[102,'EPSILON FOODS LTD # EQUITY']],[584,[22,'INE000E01012'],[271,'12.000'],[327,'--'],[367,'--'],[417,'--'],[451,'12.000'],[490,'10.5000'],[556,'126.00']],[580,[102,'SHARES']],
  [564,[23,'Portfolio Value ` 1,476.00 as on 30-09-2026']],
  [540,[24,'MF & DISTRIBUTOR DETAILS FOR MF UNITS HELD IN CDSL']],[470,[22,'1208160012345678'],[107,'INF000C01AB1'],[433,'0'],[486,'.62'],[573,'0']],
  [570-200,[191,'MUTUAL FUND UNITS HELD AS ON 30-09-2026']],
  [322,[29,'Scheme Name'],[107,'ISIN'],[144,'Folio No.'],[262,'NAV (`)'],[345,'Valuation (`)']],
  [290,[22,'A123G - ZETA ELSS Tax']],[286,[190,'MFS-']],
  [282,[22,'Saver Fund - Direct'],[91,'INF000Z01AA2'],[144,'12345678'],[235,'45.678'],[261,'123.4567'],[309,'5,000.00'],[359,'5,639.26'],[421,'0'],[446,'0.62'],[505,'0'],[525,'639.26'],[562,'12.79']],
  [280,[186,'DIRECT']],[276,[22,'Plan - Growth']],
  [266,[22,'Grand Total'],[309,'5,000.00'],[359,'5,639.26']],
  [16,[500,'Page 5 of 5']]);
export const statement=[summary,acme,delta,deltaMore];
