# Automation and Innovation Opportunities: Pashupati ERP

**Date:** 24-Dec-2026
**Covers:** Pashupati Polytex (recycling) and Pashupati Laminators (packaging)
**Status:** Ideas for discussion. Nothing here is built or agreed with the client.
**Related:** [Scope](ERP_Prototype_Scope.md) · [User stories](ERP_User_Stories.md)

---

## 1. Summary

Most of the value sits in three places: **what is paid for scrap, how much of it becomes product, and how little has to be typed by hand.**

| Rank | Opportunity | Why it comes first |
|---|---|---|
| 1 | **GST automation for scrap buying** | The rules for plastic scrap reportedly changed on 1 November 2026 (Section 2) |
| 2 | **Weighbridge connected to the ERP** | Every scrap payment depends on this number, and today's design has it typed in |
| 3 | **Dealer quality score** | Shows which dealers are really cheap after losses. Uses data the ERP already collects |
| 4 | **WhatsApp alerts and approvals** | The plant head can act without opening the ERP |
| 5 | **Bale-to-invoice traceability** | Supports recycled-content claims, which customers increasingly need |

**In daily use:** Section 6 shows how AI and automation could cut typing and guide each person to their next task.

**Why yield matters:** the scope assumes about 175 tonnes of bottles a day at Polytex. At that volume, each 1 percentage point of yield is about **1.75 tonnes of extra output a day**.

---

## 2. Act first: GST changes for plastic scrap

Two tax-news sites report these changes from **1 November 2026** for plastic waste and scrap (HSN 3915). **The client's CA must confirm them against the official notifications before anything is built.**

| Reported change | What it means here | What the ERP could do |
|---|---|---|
| The registered buyer pays GST under reverse charge (RCM) when the dealer is unregistered [1][2] | Affects purchases from many kabadiwalas | Work out the RCM amount and keep a register of what is payable |
| The buyer deducts GST TDS when the dealer is registered. One source gives 2%, with no deduction for contracts up to ₹2.5 lakh [1] | A deduction on some dealer payments | Track each contract's value, calculate TDS and prepare the return data |
| The registration exemption for scrap suppliers is withdrawn. The sources differ on exactly who is affected [1][2] | Some dealers may need to register | Record each dealer's status and prompt for a re-check before payment |

**Deadlines worth automating**
- **Self-invoice:** due within 30 days of receiving goods from an unregistered supplier under RCM [3]. The ERP could create it with the GRN and warn before day 30.
- **E-invoice for self-invoices:** one source reports this starting 1 January 2027 [4]. This is not confirmed.
- **Sales e-invoices:** businesses with turnover of ₹10 crore or more must report within 30 days [5].

**Effect on the prototype:** it already shows an "RCM applicable" badge and a self-invoice. It has no RCM payable register, GST TDS or deadline alerts.

---

## 3. What the prototype already automates

These are selling points now, not future ideas:
- The PO and GRN are created when the plant head approves the scrap rate.
- Net weight, accepted weight and yield are calculated.
- Rates more than 5% above the day's average are flagged.
- Discounts beyond 3% go for approval.
- Printed bag orders create production orders.
- The GST type (CGST + SGST or IGST) is chosen automatically.
- Low stock and overdue returnable items raise alerts.

---

## 4. Automation opportunities

**Effort** is a rough judgement: **Low** is mostly software, **Medium** needs an outside service or simple device, and **High** needs machinery or major integration.

### 4.1 Gate and weighbridge

| Idea | How it helps | Needs | Effort |
|---|---|---|---|
| **Read weight directly from the weighbridge** | Removes typing errors and makes weights harder to alter | Connection to the weighbridge display unit | Medium |
| **Photos at each weighing** | Proof of vehicle, load and driver in a dispute | 2–4 cameras | Medium |
| **Number plate reading** | Fills in the vehicle number and matches it to the gate entry | Camera and software, plus a manual fallback for dirty plates | Medium |
| **Unusual weight alerts** | Flags a truck whose empty weight differs from its past visits | Vehicle history | Low |
| **Truck booking by dealers** | Reduces queues and shows expected scrap for the day | WhatsApp or a simple web form | Medium |

Unattended weighbridges with cameras, vehicle identification and position sensors are already sold in India [6]. Vendors claim they reduce fraud, but no independent figures were found.

### 4.2 Scrap buying

| Idea | How it helps | Needs | Effort |
|---|---|---|---|
| **Dealer quality score** | Ranks dealers by rejects, moisture and deductions, not just price | Existing receipt data | Low |
| **True cost per usable kg** | Shows when a cheaper dealer actually costs more | Rate, deductions and yield by batch | Low to Medium |
| **Suggested rate** | Offers a fair range from recent rates, quality and stock level | A few months of real data | Medium |
| **Auto-approve normal rates** | The plant head reviews only the unusual ones | Limits agreed by the client | Low |
| **Moisture meter reading** | Replaces an estimate that directly changes payment | Suitable meter and a sampling method | Medium |

**Example of true cost** (illustrative numbers):

| Dealer | Rate paid | Usable output | Cost per usable kg |
|---|---|---|---|
| A | ₹40/kg | 80% | **₹50.00** |
| B | ₹42/kg | 88% | **₹47.73** |

Dealer B charges more but costs less.

### 4.3 Recycling production (Polytex)

| Idea | How it helps | Needs | Effort |
|---|---|---|---|
| **Belt scales at key stages** | Measures input and output instead of relying on typed figures | Scales on selected lines | Medium |
| **Automatic downtime capture** | Records short stops that people forget. The operator only picks the reason | Run/stop signal from each machine | Medium |
| **Bale opener as the pace-setter** | It feeds every later step. Tracking its load and jams gives early warning of a shortage downstream | Motor current sensor | Medium |
| **Yield drop alert during the shift** | Lets the supervisor act before the shift ends | Belt scales or hourly entries | Low to Medium |
| **Optical sorting** | Removes PVC, wrong colours and other plastics more consistently | Sorting machine and plant trial | High |
| **Early warning of machine faults** | Finds bearing or blade wear before a breakdown | Vibration and temperature sensors | High |

Optical sorters are sold in India, but no independent plant results were found. Performance depends heavily on how contaminated the incoming material is [7], so **trial it on the client's own bales before buying**.

### 4.4 Packaging production (Laminators)

| Idea | How it helps | Needs | Effort |
|---|---|---|---|
| **Loom monitoring** | Shows which of about 40 looms are running, stopped or slow | Sensor per loom | Medium |
| **Automatic loom planning** | Matches fabric shortfalls to free looms and due dates | Reliable loom speeds and order dates | Medium |
| **Camera fabric inspection** | Finds holes and missing threads during weaving | Cameras and trials on woven PP | High |
| **Print check against artwork** | Stops a wrong or faded print before a full run | Camera and approved artwork | High |
| **Automatic bag counting** | Accurate bale counts and fewer customer disputes | Counter on the stitching line | Medium |

Loom monitoring products exist [8]. The search did not find a proven camera system for circular PP looms, so treat that idea as an experiment.

### 4.5 Quality, stock and dispatch

| Idea | How it helps | Needs | Effort |
|---|---|---|---|
| **QR label on every lot and bale** | Scan to move, check or dispatch. Prevents loading the wrong lot | Label printer and phones | Low to Medium |
| **Reorder suggestions** | Drafts a purchase request before stock runs out | Real usage and delivery times | Low |
| **Dispatch check by scanning** | Confirms the loaded lots match the order and passed QC | QR labels | Low |
| **Stock count by phone** | Faster counts with differences shown at once | QR labels | Low |
| **Test certificate with the invoice** | Sends quality results without manual paperwork | Lab results in the ERP | Medium |

### 4.6 Sales, accounts and management

| Idea | How it helps | Needs | Effort |
|---|---|---|---|
| **Live e-invoice and e-way bill** | Replaces the prototype's mock numbers | Government-approved service provider | Medium |
| **Accounting sync** | Avoids entering bills twice | Name of the client's current software | Medium |
| **WhatsApp daily summary** | Yield, losses, trucks and pending approvals each morning | WhatsApp Business service | Low to Medium |
| **WhatsApp approvals** | Faster decisions when the plant head is away | Secure link and an approval record | Medium |
| **Order status for customers** | Fewer "where is my order?" calls | Order tracker plus messages | Low |

---

## 5. Bigger innovations

These could set the client apart, but each needs a small trial first.

### 5.1 Recycled material passport
A QR code on a fibre bale or invoice shows its source batches, recycled content and quality results. Internally, the ERP links scrap receipt → lot → finished goods → invoice.

- **Why now:** reported recycled-content targets for rigid plastic packaging rise from 30% in 2025-26 to 40% in 2026-27 and 60% by 2028-29 [9]. Brands will need evidence, and the 2026 rules reportedly require independent verification.
- **Limit:** material from many trucks is mixed during washing. The honest claim is a **mass balance** (total in against total out), not that one bale came from one truck.

### 5.2 EPR credit tracker
Calculates eligible recycled quantity from actual production, links it to supporting documents and shows what is available, sold or used. The client already promotes its EPR work, so this fits its business.

### 5.3 Photo-based bale grading
A phone photo suggests the likely mix of clear, green and coloured bottles. Staff confirm or correct it, which also creates training data. Photos show only the outside of a bale, so this should **support, not replace**, sorting and weighing.

### 5.4 Best recipe finder
Compares scrap mix, dealer, machine, shift and settings to find what gives the best yield and fibre quality. It needs several months of accurate shift data.

### 5.5 Ask the ERP
The plant head asks in Hindi or English: *"Why was Wash Line 2 low yesterday?"* The answer must show the records it used, so it can be checked.

### 5.6 Voice entry for supervisors
A supervisor speaks the shift log in Hindi and confirms the figures on screen. Factory noise makes a trial essential.

### 5.7 Energy per tonne
Meters on major lines show electricity cost per tonne next to yield. This reveals lines that perform well on yield but are expensive to run.

---

## 6. AI and automation in the user experience

**Goal:** people should confirm, not type. The ERP fills in what it knows, points out what is unusual and suggests the next step.

### 6.1 Five design rules

1. **Fill first, ask second.** Start every form with the best available values.
2. **Show why.** Each suggestion gives its reason, such as "based on this dealer's last 5 trucks".
3. **One tap to accept, one tap to change.** AI never saves or approves by itself.
4. **Mark AI values clearly** until a person confirms them, and record who did.
5. **Work without AI.** If it is wrong, slow or offline, the normal form still works.

### 6.2 What each person would experience

| Person | Today in the prototype | With AI and automation |
|---|---|---|
| **Gate security** | Types vehicle, driver and dealer | Photographs the number plate. A returning truck's details fill in, and the guard taps **Confirm** |
| **Weighbridge operator** | Types gross and tare | Weight appears when the truck is steady, with a warning if the empty weight looks unusual |
| **Purchase officer** | Enters grades, deductions and rates | Sees a suggested grade split, usual deductions and a fair rate range, each with its reason |
| **Shift supervisor** | Fills in the shift log | Opens a log already filled from the plan and last shift, then corrects it by tapping or speaking |
| **QC inspector** | Works through the oldest lots first | Sees riskier lots first and can add a photo. Remarks are drafted from it |
| **Store keeper** | Checks stock and raises alerts | Gets a ready-made purchase request to review and send |
| **Sales** | Types quotes line by line | Pastes a customer's WhatsApp message or email, and a draft quote appears |
| **Plant head** | Opens the dashboard and each approval | Starts with a short briefing and a ranked list of decisions |

### 6.3 Features worth building

**Effort** uses the same scale as Section 4.

| Feature | What the user sees | Uses AI? | Effort |
|---|---|---|---|
| **My Next Tasks** | Each role opens to its most urgent jobs, not a menu | No, rules | Low |
| **Smart defaults** | Shift, machine, zone, dealer and usual items already chosen | No, history | Low |
| **Mistake catcher** | "Output is higher than input. Did you mean 10,250, not 102,500?" | Mostly rules | Low |
| **Morning briefing** | Three lines: what went well, what went wrong, what needs a decision | Yes | Low to Medium |
| **Explain this number** | Tap a yield figure to see what caused the change, with links to the records | Yes | Medium |
| **Approval assistant** | Normal, check or unusual, with the reasons and past comparisons | Rules, then AI wording | Medium |
| **Read a document** | Photograph a dealer bill or lorry receipt and the form fills in | Yes | Medium |
| **Message to quote** | A pasted enquiry becomes a draft quote | Yes | Medium |
| **Voice entry** | "Wash Line 2, 45 minutes stopped, screen choke" fills the downtime form | Yes | Medium |
| **Ask or do** | The search box also accepts "show trucks inside over 3 hours" or "start a returnable pass" | Yes | Medium |
| **Hindi and English** | Screens, voice and help in the user's language | Partly | Medium |
| **In-screen helper** | Answers "What is tare?" or "Why can't I save?" where the user is stuck | Yes | Low to Medium |

Many of the best improvements need **no AI at all**. Simple rules are cheaper, faster and easier to trust, so start there.

### 6.4 Example: the plant head's morning

> **Good morning. Polytex, yesterday**
> - Yield was **82.4%** against a target of 85%.
> - **Wash Line 2** caused most of the gap: 2 hours 10 minutes stopped, mainly screen choke.
> - **3 approvals** are waiting. Two look normal. One rate is **9% above average**.
>
> **[Review the unusual rate]  [See Wash Line 2]  [Approve the 2 normal ones]**

*The figures are illustrative.* The last button still opens a summary and asks for confirmation.

### 6.5 Example: a scrap truck with less typing

| Step | The person does | The ERP does |
|---|---|---|
| 1. Arrival | Takes a photo and confirms | Reads the plate and fills in past driver and dealer details |
| 2. Weighing | Checks the figure | Captures the weight and photo |
| 3. Sorting | Corrects the suggested split | Suggests grades from the dealer's history |
| 4. Rate | Accepts or changes it | Shows a fair range and the reason |
| 5. Approval | Plant head approves | Highlights only what is unusual |
| 6. Paperwork | Reviews it | Creates the PO, GRN and draft self-invoice, and tracks the deadline |

### 6.6 Keeping it safe and trusted

| Risk | Safeguard |
|---|---|
| AI misreads a number | Show the photo beside the value and require confirmation for weights, rates and tax |
| A confident but wrong answer | Link every answer to its records, and say "not enough data" when that is true |
| People accept everything without looking | Highlight unusual values, sample-check accepted suggestions and never pre-tick approvals |
| A user sees data they shouldn't | The assistant follows the same role permissions as the screens |
| Hidden instructions in a pasted message or document | Treat the content only as data. It can fill a draft but never trigger an action |
| Business data sent to an outside AI service | Agree with the client what may be sent, stored and used for training |
| Too many alerts | Limit alerts by role, combine similar ones and let users mute them |

### 6.7 What to build first

| Order | Features | Why |
|---|---|---|
| **1** | My Next Tasks, smart defaults, mistake catcher | Rules only, useful from day one |
| **2** | Morning briefing, approval assistant, explain this number | Strong value for the plant head, the main audience |
| **3** | Read a document, message to quote, voice entry | Saves the most typing, but must be tested on real bills, messages and factory noise |
| **4** | Ask or do, suggested grades and rates | Needs trusted data and careful permissions |

**For the client demo:** My Next Tasks, the morning briefing and the approval assistant could be shown using the prototype's existing data. Any scripted AI reply should be labelled **"Demo: sample AI response"**, so the client knows what is real.

**Measure it by:** time to complete a truck entry or shift log, fields typed per form, corrections after saving, and how often suggestions are accepted, changed or ignored.

---

## 7. What should stay with people

| Decision | Why |
|---|---|
| Rates outside agreed limits | Dealer relationships and market judgement matter |
| Final QC failure or release of a held lot | Someone must be accountable to the customer |
| Changing a recorded weight | Needs a reason, an approver and a permanent record |
| Tax treatment | The CA sets the rules. The ERP only applies them |
| Blocking a dealer | A score can mislead when there are few deliveries |

---

## 8. Suggested roadmap

Each phase supplies the data needed by the next.

| Phase | Build | Move on when |
|---|---|---|
| **0. Real system** | Server, database, secure logins, audit record, CA-approved GST rules | Both plants use it daily |
| **1. Quick wins** | Dealer score, true cost, deadline alerts, daily summary, reorder suggestions, next tasks, smart defaults, mistake catcher | Staff trust the numbers |
| **2. Connect** | Weighbridge, cameras, QR labels, e-invoice, e-way bill, accounting sync | Weights and lots no longer need typing |
| **3. Measure machines** | Downtime sensors, belt scales, loom monitoring. Start with **one line** | Sensor and manual figures agree |
| **4. Predict and differentiate** | Material passport, EPR tracker, suggested rates, recipe finder, camera trials | Each trial proves its value |

**Start the passport's data early.** Lot links must be recorded from Phase 0, because missing history cannot be recreated later.

---

## 9. How to judge success

Record today's figures before starting. Without a baseline, no saving can be proved.

| Measure | Improved by |
|---|---|
| Yield % by line and dealer | Dealer score, belt scales, sorting |
| Cost per usable kg | True cost, suggested rate |
| Truck time from gate IN to OUT | Weighbridge link, truck booking |
| Weights entered or changed by hand | Weighbridge link |
| Unrecorded downtime | Machine sensors |
| Time to approve | WhatsApp approvals, auto-approval |
| Late or missing GST documents | Deadline alerts |

---

## 10. Main risks

| Risk | How to reduce it |
|---|---|
| Wrong data leads to wrong advice | Connect scales before building predictions |
| Staff feel watched | Explain the purpose and use early data to fix machines, not to blame people |
| Poor internet at the plant | Gate and shift screens must work offline and sync later |
| Dust, water and heat damage devices | Use industrial-grade equipment and test one line first |
| Old machines have no data output | Start with simple add-on sensors |
| Dealers distrust automatic deductions | Give them the photo, weight slip and calculation |

---

## 11. Questions for the client

1. Which costs more today: scrap quality, low yield, downtime or paperwork?
2. What make and model are the weighbridge display units, and do they have a data port?
3. Which machines have a PLC or any digital output?
4. Which accounting software is used?
5. What has the CA advised about the November 2026 scrap changes?
6. How are EPR and recycled-content records kept today?
7. Which customers ask for traceability or test certificates?
8. Is there reliable internet at the gate, yard and shop floor?

**Suggested pitch:** show the working prototype, then offer three next steps: **GST automation, a connected weighbridge and dealer scoring**. They are practical and easy to explain, and they provide the data for everything after.

---

## Sources

Based on web searches on 24-Dec-2026. Pages 1 and 2 were read in full. The others were seen only as search summaries. Several are vendor or news sites, so check official documents before relying on them.

1. [CalcGuru: GST on scrap from 1 November 2026](https://calcguru.in/tax-updates/gst-scrap-reverse-charge-registration-tds-1-november-2026/)
2. [CorpLaw Updates: scrap trade RCM, registration and TDS changes](https://www.corplawupdates.in/updates/gst-scrap-trade-rcm-registration-tds-changes)
3. [CBIC: Rule 47A](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule47a_v1.00.html) and [Taxscan: 30-day self-invoice checklist](https://www.taxscan.in/top-stories/gst-rcm-self-invoice-under-rule-47a-30-day-checklist-for-recipients-1448435)
4. [TaxGuru: RCM invoices from 1 January 2027](https://taxguru.in/goods-and-service-tax/gst-invoicing-rcm-invoices-1-january-2027.html)
5. [KPMG: 30-day e-invoice reporting](https://kpmg.com/us/en/taxnewsflash/news/2024/12/tnf-india-new-group-of-taxpayers-required-to-report-invoices-within-30-days.html)
6. [Matrix: weighbridge integration case study](https://www.matrixcomsec.com/wp-content/uploads/2023/06/Matrix-IPVS-Kutch-Manufacturing-Unit-Weighbridge-Integration-Case-Study.pdf) and [Avery Weigh-Tronix: unmanned weighbridge](https://www.averyweigh-tronix.com/en-in/product/smartower-unmanned-weighbridge-system)
7. [Sorting consultant on PVC in PET flakes](https://tr.linkedin.com/in/oliviacolorsorter) and [IndiaMART: plastic colour sorters](https://m.indiamart.com/impcat/plastic-color-sorter.html)
8. [AxisWEAVE 4.0 loom monitoring](https://www.slideshare.net/ateindia/axisweave40-weaving-loom-monitoring-and-analytics-solution)
9. [Chambers: overview of EPR for plastic](https://chambers.com/articles/an-overview-of-extended-producer-responsibility-for-plastic-waste-management) and [Packaging Gateway: 60% recycled content target](https://www.packaging-gateway.com/features/india-targets-60-recycled-content-in-rigid-packaging/)
