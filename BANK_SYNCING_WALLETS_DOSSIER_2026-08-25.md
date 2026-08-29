RESEARCH DOSSIER               ·   STASH AI / ASTRA AI          ·    25 AUGUST 2026




Bank syncing and virtual wallets at
300 users
What a pre-revenue UK app can actually reach today — which providers will
onboard it, what each one costs, where the regulatory perimeter sits, and which of
the blockers it has been given are real.




SUBJECT                            ENTITY                      SCOPE                        METHOD

Stash AI, personal finance         STASH AI LTD, company       Account information (AIS),   Four parallel research
iOS app. Live on the App           no. 17428170.               payment initiation, stored   tracks. Primary sources
Store, just under 300 users,       Incorporated 29 Aug 2026;   value, embedded savings,     preferred; every unverified
pre-revenue.                       trading since ~Feb 2026.    App Store rules.             claim is flagged in Part 10.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                               1
CONTENTS


What is in this document


01          Findings — the four conclusions that change the decision


02          The regulatory position — agent registration, the perimeter, safeguarding, what's coming


03          UK bank syncing — provider by provider, with onboarding models and coverage


04          Bank syncing outside the UK — the self-serve route, costed


05          Virtual wallets and savings — what's criminal, what's priced out, what's open

06          Apple App Store — the constraints that apply before any of this ships


07          Cost at 300 users — every path modelled side by side


08          Recommended sequence — thirty days, in order


09          Questions to put in writing — per counterparty


10          Confidence register — verified against primary sources, versus not


—           Sources — full citation list



     HOW TO READ THE VERDICTS

     Options carry one of four typed states throughout this document.      OPEN   means reachable now, on the current
     entity or a same-day incorporation.    GATED   means reachable but behind a sales cycle, an approval, or a
     dependency.    DEAD   means the door is shut on price, product fit, or policy.   NOT POSSIBLE   means the law forbids
     it, not the vendor.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                 2
PART 01


Findings

Two of the blockers are somebody's credit policy wearing a regulator's coat. Two more are real and haven't been
counted.


1. The "one year of trading" rule does not exist in law



This is the clearest finding in the research, and it was checked against the statute rather than against commentary.

Payment Services Regulations 2017, reg 34(7) is drafted as a closed list. The FCA "may refuse to include the agent on
the register only if":

   it has not received the reg 34(3)(a) information, or is not satisfied that information is correct;
   it is not satisfied that the directors and managers are fit and proper persons;
   it has reasonable grounds to suspect money laundering or terrorist financing.

Trading history is not among them. The FCA has no legal power to refuse an agent registration on the grounds that the
applicant is new. A grep of the full FCA Approach Document version 8 (May 2026, 16,329 lines) for trading-history
language returns two hits, both about an applicant firm's initial capital reserves, neither about agents.

Reg 34(3)(a) — the exhaustive list of what a principal must supply — asks for the agent's name and address, its AML
control mechanisms, the identity and fitness of its directors and managers, the payment services it is appointed for, and
its identification code. No accounts. No tenure.

What providers gate on instead is visible in their own published criteria. Plaid's is "Plaid customers on our 'Scale' plan
are eligible to apply" — a paid-tier gate. TrueLayer's is due diligence and ongoing compliance monitoring. Neither
mentions age.

   USE THIS

   When a provider cites the twelve-month rule, ask them in writing to identify the FCA rule it comes from. They
   cannot, because there is not one. Then point at the live App Store listing, the user base, and reg 34(7). This is a
   negotiation, not a wall — and it is worth shopping between principals rather than accepting the first refusal as
   regulatory fact.



2. A sole trader can be an FCA-registered agent — the FCA says so twice



Three independent confirmations.

Statute. Reg 2(1) defines an agent as "a person". Interpretation Act 1978, Schedule 1: "person" includes "a body of
persons corporate or unincorporate." Reg 34 contains no body-corporate requirement anywhere.

FCA guidance names sole traders directly. From the Approach Document version 8:

   "For incorporated agents these are the board members, or for unincorporated agents the partners or sole trader,
   together with any other person that has day-to-day responsibility for the management of the agent."
   §5.18




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                 3
   "For UK agents, this is the Firm Reference Number … as well as its Companies House registration number or, for
   unincorporated agents, the national insurance number(s) of those involved in the management of the agent."
   §5.25


The register proves it empirically. The FCA's PSD Agents CSV, stamped at close of business 24 August 2026:

  Total current PSD agents                                                                                 22,765


  Names that are natural persons, not corporate entities                                                   7,919    (34.8%)


  Agents registered during 2026                                                                            2,679


  Most recent individual registration found                                                                14 Aug 2026

The CSV does not record which payment services each agent is appointed for, so most of that 7,919 are likely money-remittance agents rather than
AIS agents. What it proves is legal capacity, which is the contested point.

The same holds for direct registration. The FCA's own RAISP application form carries a "Sole trader" checkbox at
Q1.2, accepts "No" for a Companies House number at Q1.4, and at Q3.1(b) asks for "where available, certified annual
accounts of the previous three years. If the applicant firm has not yet produced annual accounts, a summary of the
financial situation." The regulator explicitly contemplates an unincorporated applicant with nothing filed.


3. Apple, not the FCA, is the binding entity constraint



This one has not been counted, and it gates the whole roadmap.

   "Apps that provide services in highly regulated fields (such as banking and financial services, healthcare, gambling,
   legal cannabis use, air travel and crypto exchanges) or that require sensitive user information should be submitted
   by a legal entity that provides the services, and not by an individual developer."
   App Review Guidelines 5.1.1(ix)


   "Apps used for financial trading, investing, or money management should be submitted by the financial institution
   performing such services and must have necessary licensing and permissions in the locations where you make them
   available."
   App Review Guidelines 3.2.1(viii)


The app is already live, so this cleared review once. But adding bank sync changes the privacy label to Financial Info
and invites a fresh read of exactly this clause. Apple also does not accept trading names on developer accounts — "We
don't accept DBAs, fictitious businesses, trade names, or branches" — so "Astra AI" cannot be the App Store seller on
an individual account. A sole proprietor's personal legal name is what appears on the listing.


4. Every provider's onboarding is company-shaped, whatever the law allows



Legal capacity and commercial reality diverge here, and the research could not find a single provider that states it
onboards unincorporated sole traders. Yapily verifies "directors, shareholders, and beneficial owners" of a "customer
company". Enable Banking requires completing "the KYB process for your company". Salt Edge requires "Company
Information". None publishes a sole-trader exclusion; none publishes an accommodation either. The forms simply have
no shape for it.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                                   4
   WHAT FOLLOWS FROM ALL FOUR

   Incorporating a UK limited company is £50 and same-day at Companies House, and it simultaneously clears the
   Apple constraint, the provider-KYB constraint, and the e-money-regulations constraint in Part 5. Critically, it
   resets nothing that matters, because no FCA rule keys off entity age. The single highest-leverage action
   available is also the cheapest one in this document.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                         5
PART 02


The regulatory position

Where the perimeter actually sits, what crossing it costs, and what is changing in the next eighteen months.


Agent registration under PSRs 2017 reg 34



Reg 34 originally covered only authorised and small payment institutions. It was extended to registered account
information service providers by SI 2017/1173 reg 7, in force 13 January 2018. An AIS agent can therefore sit under a
RAISP, an authorised PI, a small PI, or an e-money institution (via EMRs 2011 regs 33 and 34).

Form                      Submitted by the principal through FCA Connect. The same form covers agents of authorised PIs,
                          small PIs, EMIs and RAISPs (Approach Doc §5.11).

Decision                  Statutory backstop of two months from a complete application (reg 34(11)(a)). In practice faster —
                          TrueLayer quotes 4–6 weeks end to end, against 6–12 months for direct authorisation.

Register                  Updated "usually within one business day" of approval (§5.30). Services may not be provided through
                          the agent until it appears (§5.31).

Fee                       No fee listed on the FCA application-fees page; Plaid states it registers agents "at no cost". Not
                          independently confirmed against FEES 3 Annex 8.

Liability                 Reg 36(2): the principal is responsible for anything done or omitted by the agent, as if it had expressly
                          permitted it. This is why principals are cautious, and why PIS agents attract more scrutiny than AIS
                          agents.

Appeal                    Refusal is referable to the Upper Tribunal (reg 34(12)).


What the principal must do


Approach Document §§5.14–5.23. The principal must maintain "appropriate and risk-sensitive policies and procedures
for countering the risk that it, or its agents, may be used to further financial crime", and must satisfy itself that the
agent's AML controls remain appropriate throughout the relationship. On fitness, §5.20:

   "Principals should carry out their own fitness and propriety checks on their agents, on the basis of a 'due and
   diligent' enquiry before making the application. The assessment should be proportionate to the nature, complexity
   and scale of risk."
   §5.20


That proportionality principle cuts in favour of a small, read-only AIS agent. The two factors assessed are honesty,
integrity and reputation, and competence and capability. The principal also needs professional indemnity insurance
covering services provided through its agents (§5.7) — a real cost driver, and a common reason for reluctance.

The structural constraint on being an agent


   "An agent of an account information service provider cannot provide or purport to provide account information
   services in its own right."
   PERG 15 Q25A; Approach Doc §5.8




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                     6
The customer contract is between the principal AISP and the consumer. The agent must disclose that it acts as agent,
and the principal obtains the explicit consent to access accounts. You keep your UX and your brand; you do not keep
the contractual relationship. This is worth understanding before pitching, because it changes what your terms of service
can say.

Two routes that avoid registration entirely


Technical service provider (PERG 15 Q25A; Approach Doc §5.10). A business that obtains and processes payment
account information in support of an AISP, but does not itself provide the information to the user, is a TSP and needs no
registration. This usually does not fit a consumer-facing app, because the app does present the data.

Delegated / partner models. Yapily Connect and Salt Edge's Partners API are built precisely so the provider holds the
licence and contracts with the end user, and the client registers nothing at all. Where this is available it is faster than
agent registration, not slower — there is no FCA filing in the loop.


Direct RAISP registration, for comparison



If no principal will take you, the direct route is less remote than it looks.

 Conditions       Reg 18 imposes only two substantive ones: the business must not include any payment service other than AIS
                  (reg 18(3)); and the applicant must hold professional indemnity insurance or a comparable guarantee (reg 18(4)).

 Application      Reg 17 requires a subset of Schedule 2 — paragraphs 1, 2, 5–8, 10, 12, 14 and 16–19. Materially lighter than full
                  PI authorisation.

 Capital          None


 Safeguarding     None. AIS is read-only; no client funds are ever received.

 Fee              £1,130 (FEES Category 3)


 Timing           Three months from a complete application (reg 9(1) as applied by reg 19); twelve months if incomplete. Real-
                  world UK experience is 4–6 months.

 Real cost        Professional indemnity insurance — third-party estimates put a seed-stage AISP at €5,000–€30,000 a year
                  (unverified) — plus the business plan, wind-down plan, security policy and AML regime the form demands.


Not a sixty-day path. A viable six-month one, and the form shows the current entity is eligible to apply today.


The e-money perimeter



This is where the wallet ambition meets criminal law, so the definitions matter precisely.

EMRs 2011 reg 2(1) defines electronic money as electronically stored monetary value representing a claim on the
issuer which (a) is issued on receipt of funds for the purpose of making payment transactions, (b) is accepted by a
person other than the issuer, and (c) is not excluded by reg 3 or 3ZA.

Reg 63 prohibits any person from issuing electronic money in the UK, "or purporting to do so", unless authorised.
Penalty on summary conviction: up to three months and a level 5 fine. On indictment: up to two years' imprisonment
and a fine. Note the phrase — marketing a wallet you cannot lawfully operate is itself the offence.

PERG 3A.3 supplies the tests. Q10: "issued on receipt of funds" means the value is prepaid. Q12: the fact that value can
be spent with the issuer does not stop it being e-money, provided it is also accepted by others. Q15 separates e-money
— "an electronic surrogate for coins and banknotes", for limited amounts and not as a means of saving — from a



Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                          7
deposit, where value is held for eventual return in a debtor-creditor relationship. And Q14 closes the obvious
workaround:

   "Putting monetary value into a trust account does not, of itself, prevent" a person from issuing electronic money.
   PERG 3A.3 Q14


The practical line: you cross into issuance the moment you (i) take user funds, (ii) record a balance that is a claim on
you, and (iii) let that balance be spent with third parties. If it can only ever be redeemed with you, it may not be e-
money — but it may then be a deposit, which is a worse problem, or a payment service requiring authorisation.

Exclusions that do not help



 Commercial             Requires authority to negotiate or conclude a sale or purchase of goods or services on behalf of one side
 agent                  only. A savings pot is neither. The FCA is explicit: "if a business acts on behalf of both the payer and payee
 PERG 15.5 Q33A         then it is likely to require our authorisation."

 Technical service      Covers IT support to a regulated firm. Does not cover holding money.
 provider
 Q39


 Limited network        Gift-card-style closed loops. Notifiable to the FCA within 28 days of exceeding €1m of transactions in 12
 Q40                    months (£280 notification fee). Usable for points and rewards; useless for savings.



Safeguarding, and why it just got more expensive



Safeguarding is mandatory for authorised PIs, authorised EMIs and small EMIs, and optional for small PIs. AISPs and
RAISPs do not safeguard at all — they are not in the list, because AIS is read-only, and reg 18(3) positively requires a
RAISP's business to include no other payment service. An AIS-only business never enters the regime.

For anyone modelling a future e-money step, the numbers changed this year. FCA PS25/12, published 7 August 2025,
brought the interim "supplementary regime" into force on 7 May 2026 via the Payments and Electronic Money
(Safeguarding) Instrument 2025, introducing CASS 15, CASS 10A and SUP changes. It requires:

   daily reconciliations of relevant funds;
   a resolution pack;
   safeguarding audits — first within six months, subsequent within four — by an auditor eligible under the
   Companies Act 2006, a deliberately narrowed pool that commentators flag as raising cost;
   monthly REP027 returns to the FCA.

There is no small-firm proportionality relief. A second-stage "post-repeal regime" — a full CASS-style regime with a
statutory trust — is confirmed in direction but has no date.


What is changing, and what it changes today



 WHEN                MILESTONE


 Nov 2024            National Payments Vision published by HM Treasury.

 Aug 2025            FCA PS25/12 on safeguarding.

 1 Dec 2025          FSCS deposit limit rises from £85,000 to £120,000 per person per bank.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                             8
 WHEN               MILESTONE


 Dec 2025           UK Payments Initiative established as cVRP scheme operator, ~31 funders.

 26 Feb 2026        Payments Forward Plan published, setting the delivery milestones below.

 7 May 2026         CASS 15 supplementary safeguarding regime in force.

 2 Jun 2026         Commercial VRP goes live — first new UK payment scheme since Faster Payments in 2008.

 14 Jul 2026        HMT consultation, Modernising Payment Services Regulation, opens. Closes 6 Oct 2026.

 Q3 2026            FCA consultation paper on the open banking long-term regulatory framework.

 Q4 2026            Data (Use and Access) Act statutory instrument for open banking laid in Parliament.

 Q1 2027            FCA policy statement on interface rules.

 By Jul 2027        FCA/PSR prioritisation statement on cVRP expires, or is replaced by legislation.


   NONE OF IT CHANGES THE POSITION TODAY

   The perimeter is unchanged. The DUAA has not displaced the PSRs authorisation or agent requirements; its first
   sectoral SI is still expected. Modernising Payment Services is an open consultation with zero present effect. The
   open banking long-term framework is at consultation stage. The CMA Order and its free mandated sweeping
   remain in force. The route available today is the route that was available in January: reg 34 agent
   registration under a principal, a delegated partner model, or direct RAISP registration.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                           9
PART 03


UK bank syncing

Nineteen providers examined. Four are reachable, four are the wrong tool entirely, and none of them publishes a
price.


   THE FINDING THAT SHAPES THIS WHOLE SECTION

   No UK-capable account-information provider publishes production pricing. Not one. Every figure in
   circulation is either a competitor's estimate — overwhelmingly from Finexer's blog, which is a market-wide SEO
   play — or an enterprise rate card from an adjacent product. The differentiator you can actually compare on is the
   onboarding model. Price is something you extract by asking, in writing, and it is negotiable in a way the
   marketing pages do not suggest.

   The one genuine published UK rate card found was Equifax's G-Cloud 14 filing, a legally-published document:
   £5,000 setup, £5,000/year maintenance, £2,500/month on a twelve-month term, plus £1.21–£5.90 per
   connection. That is the enterprise ceiling. It is also what "contact sales" quietly defaults to if you do not push
   back. A sub-300-user app should be arguing for a £0–£300/month floor.



Reachable




Salt Edge — Partners API          OPEN


Salt Edge Limited holds FCA AISP registration FRN 822499, granted 25 March 2019. The Partners API is described in
its own documentation as being "for any company that does not need to get a PSD2 Account Information Service
Provider license" — no licence, no eIDAS certificate.

The account-status ladder, confirmed directly from the Salt Edge developer docs, is the single most useful operational
fact in this section:

 STATUS         WHAT YOU GET                      HOW YOU GET THERE


 Pending        Fake providers only. Up to 10     Automatic on registration.
                fake connections.

 Test           Live providers, real bank data,   Supply application information, company information and valid callback URLs, then
                limited to 100 connections.       request test access. "We will examine your application and upgrade it to the Test
                                                  status in two business days."

 Live           Unrestricted.                     Integration review across every platform you ship on; HTTPS on all callbacks;
                                                  submit at least 7 days before your production date.


Rate limits at Test are workable for this use case: two fetches per second per institution, one automatic fetch per end
user per day, with automatic fetching windowed 02:00–06:00 local time, plus two retry attempts per day on failure.

Open question to close before building: the Partners API overview describes coverage as connecting "to PSD2
channels in the EU", while Salt Edge Limited separately holds a UK AISP registration and the wider Salt Edge platform
shows the highest UK bank count in the market (107). Confirm in writing that GB providers are in scope for Partners
specifically.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                      10
Yapily — Yapily Connect      OPEN


Yapily Connect Ltd holds FCA registration 827001; Yapily Connect UAB holds Bank of Lithuania LB002045. 42 UK
banks, 2,000+ across UK and Europe.

Two integration models are documented. Direct requires your own licence plus OBWAC and OBSeal certificates and
an Open Banking Directory organisation ID. Delegated is the relevant one: Yapily Connect handles everything and "no
direct registration [is] needed". The product page is blunt about it — "No need to become a regulated TPP" — and you
keep your own UX and brand.

Note this is faster than the agent route, not slower: there is no FCA filing in the loop at all. Yapily's own material puts a
non-regulated partnership at "just a few weeks". Ask them to confirm on paper whether this is a reg 34 agent
registration or a delegated/outsourcing arrangement, because the two have different consequences for your terms of
service.

Finexer    OPEN — FREE TO TRY


Finexer Ltd is an FCA Authorised Payment Institution, FRN 925695, covering both AIS and PIS. That matters: an
authorised PI can appoint agents under reg 34, which a RAISP-only firm cannot. Coverage is 40+ named UK
institutions including Barclays, HSBC, Lloyds, NatWest, Starling, Monzo and Revolut; OpenBankingTracker lists 71+.

It is the only provider in the market with a self-serve sandbox and no sales gate. The pricing page names three tiers —
Startup, Standard, Enterprise — with identical features and no numbers on any of them, alongside the claim "No
setup fees, no hidden fees, no cancellation fees."

Caveat, stated plainly: the FCA authorisation is real and checkable on the register. Almost every corroborating source
for the commercial claims is Finexer's own blog, which ranks for "[competitor] pricing" across the entire market while
consistently omitting competitor numbers and promoting itself. Treat the authorisation as fact and the commercial
claims as unproven until quoted.

TrueLayer — agent route       GATED


TrueLayer registers its agents with the FCA and displays them on the register, and provides the consent screens agents
use. Its own published timeline is 4–6 weeks for agent registration against six months to a year for your own RAISP.
Support documentation confirms the model exists: "You don't necessarily need a license, we also offer an Agent model,
where you could use our license", while noting there are unenumerated limitations.

32 UK banks — the lowest of the four majors — but full CMA9 coverage. Production requires a sales conversation;
truelayer.com/pricing returns 404. Sandbox is free and self-serve, which is why the integration is already coded.


Priced out or structurally unavailable



Plaid   PRICED OUT


Frustrating, because on the merits Plaid is the best fit: 58 UK banks — the highest of the big four aggregators — and a
genuinely generous agent programme, "Plaid will apply to register you as our agent with the FCA, at no cost, on your
behalf", with the FCA's two months often running faster.

Two gates close it. The programme requires the "Scale" plan. And the billing documentation is categorical:




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                               11
   "For customers based in the EU or UK, or who will be serving end users based in the EU or UK, only Custom
   plans are offered."
   Plaid billing documentation


Custom means higher minimum spend and an annual commitment, positioned at businesses with usage above
$2,000/month. Note the restriction triggers on customer domicile, so relocating the user base does not escape it.
Plaid's billing model is also punitive at small scale: the Transactions subscription charges "even if no API calls are
made for the Item", is not pro-rated, and only stops on an explicit /item/remove call — dormant users bill forever.

Enable Banking     EEA ONLY

The diagnosis already reached in-house is correct, and it is structural rather than a configuration error. Four
confirmations:

   Enable Banking's market-specifics documentation covers 30 European countries, and the UK is not among them.
   Enable Banking Oy is a Finnish entity (Espoo, licensed 12 June 2020, seven passported countries) with no separate
   FCA authorisation. Its Open Banking Ltd directory listing points to the Finnish regulator.
   Post-Brexit, EEA third-party providers that did not enter the Temporary Permissions Regime were removed from
   the OBIE production directory and are "no longer able to participate in Open Banking".
   The March 2026 changelog added exactly one GB bank (Barclays) among twelve new integrations — consistent
   with the observed "~6 GB banks, 0 in production".

Keep it. Their free "restricted production" tier — real production data from accounts you link yourself, no contract — is
the best free testing environment in the market. But stop waiting on it for the UK.

Tink, Moneyhub, Bud, Token.io, Yodlee         ENTERPRISE

Tink (Visa): 46 UK banks, 3,400+ across 18 markets, EU-passported AISP+PISP. Sandbox free; production is
enterprise-gated with custom pricing and multi-year agreements. Third-party estimates of €0.50/user/month are
unverified.

Moneyhub: FCA AISP, but 26 UK banks — the lowest coverage in the comparison. Enterprise quote only. The
£1.49/month figure that circulates online is their consumer app, not the API.

Bud Financial: per-user production pricing, contact sales, integration described as requiring "significant development
resources". No startup path.

Token.io: enterprise, PIS-led. Their data page advertises 3,000+ European banks with country breakdowns for Italy,
France, Poland and Germany — the UK is conspicuously absent.

Yodlee (Envestnet): genuinely offers an umbrella — an "extended AISP license service" for UK entities without an
FCA licence, gated by an eligibility assessment with a representative. No published pricing or coverage counts, and an
enterprise sales motion that a solo founder will not clear.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                             12
Rule out immediately



 PROVIDER        STATUS


 GoCardless      Closed to new signups and winding down. GoCardless serves a dedicated "new signups disabled" page.
 Bank Account    Independent user reports of closure date to December 2025. Even legacy users were throttled from 19 August
 Data            2024 to 10 API requests per day per access scope, with a stated plan to drop to 4 — their own docs confirm "as
                 few as 4 API calls per day for every account". Separately, GoCardless's broader open banking business carries a
                 published G-Cloud rate card with a mandatory £12,000/year platform fee plus £0.85 per transaction.

 Vyne            Dead in the UK. Wound down UK operations — announced January 2025, ceased around April 2025 — after
                 acquisition by Tarabut, which redirected to MENA.

 Ozone API       Wrong side of the market. Bank-side (ASPSP) infrastructure sold to banks so they can expose APIs; it powers
                 Engine by Starling. It is not a TPP aggregator and cannot be used to read consumer accounts. (It has launched a
                 cVRP product for non-CMA9 banks, which is relevant to Part 5, not here.)

 Neonomics       Norwegian PI, EEA-passported. 98+ banks, all Nordic and Northern European, no UK banks. EEA passporting
                 does not reach the UK post-Brexit.

 Akoya           US-only. Free sandbox, usage-based, Standard tier below 10,000 monthly connections — but no UK coverage.

 Teller ·        US-only. Covered in Part 4.
 SimpleFIN

 Fintecture      French PI (ACPR N°17248). Directories list UK banks, but no FCA registration could be verified, and an ACPR-
                 only licence cannot reach UK banks post-Brexit. Verify before spending any time.

 Klarna          Brand scrapped in mid-2023 and folded back into Klarna. Directories still list it as UK-capable — contradictory,
 Kosma           likely stale data. Not worth chasing.

 open-           A consumer/prosumer personal-finance tool at €3/month, not a B2B aggregation API. No verifiable UK coverage,
 banking.io      licence model, or KYB path. The article promoting it as a GoCardless alternative appears to be authored by its own
                 operator. Do not build on this.



Master comparison



                  UK
 PROVIDER                      CMA9     ONBOARDING MODEL                                  FREE TIER                TO PRODUCTION
                  BANKS


 Salt Edge        107          Yes      Partners API — no licence, no eIDAS. FCA          100 live                 2 days to Test
                                        822499.                                           connections at Test

 Yapily           42           Yes      Delegated registration — you register             Sandbox                  Weeks
                                        nothing. FCA 827001.

 Finexer          40–71        Yes      Under Finexer's authorised PI. FCA 925695.        Sandbox + live (self-    3–5 weeks
                                                                                          reported)

 TrueLayer        32           Yes      FCA agent registration; they file for you.        Sandbox                  4–6 weeks


 Plaid            58           Yes      Agent model, free — but Scale plan only,          10 Production Items      Sales cycle
                                        and UK/EU is Custom-plan-only.

 Enable           ~1–6         No       Multi-tenant under EB's licence, or your own      Restricted               UK blocked
 Banking                                eIDAS.                                            production

 Tink             46           Yes      EU-passported AISP/PISP.                          Sandbox                  Enterprise




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                        13
                      UK
  PROVIDER                         CMA9      ONBOARDING MODEL                                    FREE TIER                 TO PRODUCTION
                      BANKS


  Moneyhub            26           —         FCA AISP; licence-sharing unverified.               Test banks                Enterprise


  Yodlee              —            —         "Extended AISP license service" for                 —                         Enterprise
                                             unlicensed UK entities.

  GoCardless          105          Yes       Closed to new signups.                              Was free                  Impossible
  BAD

  Equifax             —            —         Enterprise. £5k setup + £5k/yr + £2.5k/mo           None                      Enterprise
  price anchor                               + £1.21–5.90/connection.

Bank counts from OpenBankingTracker's UK comparison, August 2026. "Free tier" figures are what the provider documents, not what sales will offer.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                                  14
PART 04


Bank syncing outside the UK

One provider is self-serve, open to a UK sole trader, publicly priced, and has no minimum. Everything else is
sales-gated or costs six times more.


Stripe Financial Connections                   OPEN TODAY, NO INCORPORATION NEEDED



It is the only provider that is simultaneously self-serve, explicitly open to a UK business with no US entity, open to an
unincorporated sole trader, publicly priced, and free of any minimum or annual commitment.

The availability statement from Stripe's own documentation: "Financial Connections is available for businesses in the
following countries, for use with US bank accounts" — a list of 35 countries that includes GB. Personal finance apps are
a named use case: "Collect user accounts and gain access to account data to build more complex integrations, such as
personal finance apps." Coverage is over 97% of US bank accounts across roughly 12,000 institutions, with a hosted
microdeposit fallback for the rest.

Published pricing, verified 25 August 2026


  PRODUCT                                      PRICE       UNIT


  Instant bank account verification            £1.25       per verified account, one-off

  Transactions                                 25p         per institution, per account holder, per month — daily refresh included

  Balances                                     10p         per successful API call

  Account owners                               £1.25       per successful API call

From stripe.com/en-gb/financial-connections. Custom pricing exists for high volume; no minimum applies to pay-as-you-go.


KYB for a GB sole trader


Querying Stripe's requirements for a GB account of type individual returns exactly this field set:

   business_profile.mcc · business_profile.url · business_profile.product_description ·
   business_profile.support_phone · individual.first_name · individual.last_name ·
   individual.address.line1 / postal_code / city · individual.dob.day / month / year ·
   individual.phone · individual.email · tos_acceptance.ip · tos_acceptance.date · external_account



No company number. No incorporation certificate. No EIN. No beneficial-owner filings. Personal identity, an
address, a date of birth, a live business URL, a product description and a UK bank account. That is the whole KYB
surface, and it is why this is the fast path.

Cost at 300 users


Assume 300 users linking two institutions each — 600 connections — refreshed daily.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                         15
   300 users × 2 institutions                                                                           600 connections

   Transactions @ 25p per institution / holder / month                                                    £150.00 / mo

   Daily background transaction retrieval                                                                        included


   Steady-state recurring                                                           £150.00 / mo     (£0.50 per user)

   One-off at link time: 600 × £1.25                                                                              £750.00

   If balances polled daily: 600 × 30 = 18,000 calls × 10p                                               £1,800.00 / mo

   If balances refreshed on app-open only: ~4,800 calls × 10p                                             £480.00 / mo




   THE SINGLE MOST EXPENSIVE MISTAKE AVAILABLE

   Balances are billed per successful API call, while transactions carry daily refresh inside the subscription. Poll
   balances on a schedule and you pay twelve times your transactions bill for data you could derive from the
   transaction feed. Derive balance from transactions, or refresh only on app-open, and respect the
   next_refresh_available_at throttle. That one architectural decision is the difference between £150 and
   £1,950 a month.


Two operational gates


Live-mode balances and transactions require a completed Financial Connections registration via the Stripe dashboard.
It is an in-dashboard form rather than a sales process, but its turnaround and questions could not be verified from
outside.

More consequentially: "After activating a Stripe service on a live account, you can't change the business origin
country." Activating as a sole trader and incorporating later means a new Stripe account, not a migration. Weigh that
against the fact that this is the one path that does not wait on Companies House.


Everything else, for completeness



                                                                               NON-US
 PROVIDER             ENTRY PRICE                          FREE TIER                              SELF-SERVE?
                                                                               COMPANY?


 Stripe FC            £1.25/account                        Sandbox             Yes — GB           Yes
                      25p/institution/mo                                       listed

 Teller               $0.30/enrolment/mo                   100 live            Unverified         No — KYB, "contact
                      $0.10/balance call                   enrolments                             Teller"

 Plaid                Not published                        10 Items, US/CA     Custom plan        No, for UK customers
                                                           teams only          only

 SimpleFIN            $0 to developer                      Developer side      Yes — no KYB       Yes
                      $15/yr to end user                   free

 Quiltt               $100/mo, 50 MAU                      No                  Unverified         Yes — but bring your own
                      then $2/MAU                                                                 Plaid keys, so additive

 Akoya                Not published                        Free sandbox        US consortium      Sandbox only

 MX · Finicity ·      Not published                        No                  Unverified         No — demo request
 Yodlee · Method




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                16
                                                                               NON-US
 PROVIDER                ENTRY PRICE                       FREE TIER                              SELF-SERVE?
                                                                               COMPANY?


 Belvo                   $1,000/mo                         Sandbox             Yes                No
 LatAm


 Basiq                   $0.50/user/mo + platform fee      Sandbox             Yes — 12-month     Partly
 Australia                                                                     minimum

 Akahu                   $0.50–2.50/user/mo                Own accounts        Yes                No
 NZ                                                        only

 Fuse                    Not published                     —                   —                  Docs last updated 3+
                                                                                                  years ago — treat as
                                                                                                  dormant


What each would cost at 300 users × 2 connections




   Stripe FC — transactions only, balances derived                                                            £150 / mo

   Teller — 600 enrolments × $0.30                                                                            $180 / mo

   Quiltt Builder — $100 + 250 extra MAU × $2, plus Plaid                                                   $600 / mo +

   Basiq — 300 × A$0.50, plus undisclosed platform fee                                                     A$150 / mo +

   Belvo Launch                                                                                             $1,000 / mo

   Plaid Custom — floor implied by docs, annual commitment                                                 ~$2,000 / mo


   Cheapest with no commitment, non-US company accepted                                                       Stripe FC



Teller's free developer tier — 100 live enrolments with real bank data — is genuinely useful but runs out at roughly
17% of the current user base, and production is not self-serve. Its legal terms were last revised in June 2021, with no
published DPA, no SCCs or IDTA, and SOC 2 Type 2 listed as an enterprise-tier feature. For a UK controller that is a
real Article 28 gap.


Data protection consequences



Pivoting the user base does not escape UK GDPR. The controller is established in the UK, so UK GDPR applies
regardless of where users sit — and the ICO's international transfers guidance is explicit that the rules apply to
organisations "including sole traders and self-employed individuals".

Sending US users' bank data to a US aggregator is a restricted transfer where the recipient is a separate legal entity
outside the UK. Mechanisms, best first:

 1. UK Extension to the EU–US Data Privacy Framework. Still live; the ICO page was updated 30 July 2026
   clarifying that the UK's US adequacy regulations are independent of the EU's. Requires the recipient to hold active
   DPF status, registered for non-HR data, re-checked periodically.
 2. IDTA, or the UK Addendum plus a transfer risk assessment, where the recipient is not DPF-certified.
 3. Contract with the vendor's UK or EU entity — cleanest. Plaid operates Plaid Financial Ltd (UK) and Plaid B.V.
   (NL). Stripe publishes a DPA, a Data Transfer Addendum and a sub-processor list, and routes to a regional
   contracting entity.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                              17
One nuance specific to Stripe Financial Connections: its merchant terms show Stripe collects linked-account data for its
own purposes too — "share your financial data with Stripe and our affiliates… assess your eligibility for and offer you
Services" — and names Finicity Corporation as a data source. So Stripe is not a pure processor here, and the privacy
policy has to say so. The upside is that it delivers Mastercard/Finicity coverage without an enterprise contract.

   STRATEGIC CAVEAT

   The US is not the stable, cheap market it looks like from here. CFPB Section 1033 is enjoined and under
   reconsideration — a preliminary injunction on 29 October 2025 barred enforcement, the first compliance
   deadline of 1 April 2026 passed with no binding effect, and the reopened rulemaking explicitly covers whether
   data providers may charge fees. JPMorgan and Plaid struck a paid data-access deal in September 2025. US bank
   data is trending toward per-access fees, not away from them. Treat this track as a way to keep shipping while the
   UK clears — not as a market pivot.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                           18
PART 05


Virtual wallets and savings

Custody is closed. Introducing users to somebody else's savings account is not — and that turns out to be a much
bigger opening than it sounds.


The single most useful regulatory fact in this document



   "Accepting deposits is the only regulated activity that applies to deposits, except for those regulated activities that
   can apply to property or assets that are not specified investments."
   PERG 2.7.2-A


Arranging, introducing and advising on ordinary (non-structured) deposits are all outside the perimeter. No
Article 25 permission. No appointed-representative status. No deposit-broking licence. This is why Bondsmith's own
site can carry the line "Bondsmith's savings platform is not regulated by the FCA" without that being a red flag.

The only thing that bites is financial promotions. "Accepting deposits" is a controlled activity under Schedule 1 Part 1
of the Financial Promotion Order 2005, and deposits are a controlled investment, so section 21 FSMA applies:
promotional copy must be approved by an authorised person. In practice the savings partner signs it off, which is a
workflow question, not a licensing one.


Embedded savings — accounts held elsewhere




Bondsmith     CALL THEM

The closest available fit, with one correction to the working thesis. Bondsmith accounts are not held in the user's own
name. Reading the actual Bondsmith/Snoop end-user terms: accounts are "opened in BSNL's name but held on trust for
clients" — Bondsmith Savings Nominees Ltd acting as bare trustee, hub account at HSBC, deposit accounts at partner
banks, with FSCS pass-through to the beneficiary.

Bondsmith itself is an EMI, FRN 955601, not a bank. The minimum deposit on the Snoop product is £1, which is
exactly the right shape for a student-facing app. Its live precedent partner is Snoop, which is Vanquis-owned. No
commercial terms are published anywhere.

Raisin UK    BEST PUBLIC SIGNAL


The distribution-partner programme is the most promising language found in the entire category: "transparent
commission models – without fixed costs or heavy upfront investments." Full white-label API, co-branded front end, or
adviser-led models. UK coverage. Contact is newpartner@raisin.com. No published minimums — which cuts both
ways, but "no fixed costs" is a starting position worth testing.

Flagstone    WORTH A CALL


FRN 605504 under the PSRs 2017. Three partnership tiers — full API, white-label, or a plain referrer arrangement —
and claims 5,000+ partners. The referrer tier is the low-friction one. Its high-net-worth cash focus makes it a poorer fit
for the balances a student-facing app would generate, but the referrer route costs nothing to ask about.
partnerships@flagstoneim.com.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                 19
The architecture you actually want, and why you cannot have it yet


The genuine "account in the user's own name" model is Chip and ClearBank: the account is held in the individual
customer's name at ClearBank (FRN 754568), with Chip acting as "servicing agent for ClearBank" providing "day-to-
day servicing of the account on behalf of ClearBank." Chip never touches the money.

ClearBank's stated partner bar is "established regulated financial institutions… with a proven track record" and an
"intensive process". That is precisely why this is the right answer for later and not for now. Worth knowing the shape of
the destination, though, because it tells you what to build toward.

Dead in this category


 PROVIDER                  ENTRY COST           WHY IT'S CLOSED


 Griffin                   £15,000 one-off      Published Platform Banking pricing — tiers at £3,500 / £5,000 / £10,000
                           + £3,500/mo min      minimum monthly spend, interest commission from 1.75% AER. The
                                                "Foundations" early-access programme closed September 2024.

 Insignis                  £100,000 floor       Their own calculator starts there. Adviser and HNW oriented.

 Akoni                     —                    Adviser/SME focus, absorbed by Stubben Edge.

 Wealthify                 Not published        Aimed at banks — "your banking customers". Aviva-owned.

 Nutmeg · Chip · Plum      —                    B2C competitors. No white-label offer.
 · Moneybox ·
 Sidekick

 Seccl                     From 0.1% AUA        Honourable mention on price, but it is investment custody, not deposits, and
                           no up-front cost     requires the client to hold FCA investment permissions.



Banking-as-a-service and e-money — all closed, with numbers



Weavr is the only one in the category that publishes a price, and the fine print matters more than the number.

 PROVIDER                           MINIMUM                        NOTE


 Weavr                              £1,947/mo                      Launch tier, and it is restricted to "approved B2B payments
                                                                   use cases in EU and UK" — employee benefits, expenses,
                                                                   AP, SaaS subscriptions. Consumer payments require the
                                                                   custom "Scale" tier. Setup project, product usage and
                                                                   compliance charges all extra.

 Modulr                             Bronze: 200 payments/mo        Up to Platinum at 2,500 payments and £0.24. For reference:
                                    £0.35 overage                  Plum Fintech Ltd is a registered agent of Modulr FS Ltd (FRN
                                                                   902844) — its e-money wallet is safeguarded, not FSCS-
                                                                   protected, while its savings products sit at Lloyds and
                                                                   Citibank with FSCS.

 OpenPayd                           Not published                  "Does not publish pricing. Every proposal is custom."

 Toqio                              Not published                  Explicitly B2B corporate only.

 Intergiro · Enfuce · Solaris ·     Not published                  Sales-led. Monthly platform fee, one-time onboarding
 Nium · Currencycloud · Wise                                       charge, minimum commitment — none disclosed.
 Platform · Fiat Republic ·                                        Enterprise-shaped throughout.
 Adyen for Platforms




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                      20
 PROVIDER                              MINIMUM                          NOTE


 Stripe Treasury                       Not published                    US-centric. The UK "Financial Accounts for Platforms"
                                                                        material reads as preview, terms dated 18 November 2025.

 Stripe Connect stored balance         —                                A marketplace seller-payout mechanism. Using it as a
                                                                        consumer savings vehicle would breach its terms.


Your own licence       NOT POSSIBLE ON THE CURRENT ENTITY

Electronic Money Regulations 2011, reg 6(4) requires an applicant for EMI authorisation — and by cross-reference
small EMI registration — to be "a body corporate constituted under the law of a part of the United Kingdom." A sole
trader cannot hold an e-money licence at any scale. This is a structural lock-out, not a pricing problem.

Even after incorporating, the economics do not work at this stage. A small EMI now carries the PS25/12 regime
described in Part 2: daily reconciliations, monthly returns, and an annual safeguarding audit by a narrowed pool of
eligible auditors, with no small-firm relief. An authorised EMI additionally needs £350,000 initial capital plus 2%
ongoing own funds, and a £5,640 application fee. Do not pursue this.


The non-custodial line — where it actually sits



The bright line: the moment pooled customer money sits in an account you control, you are either an
unauthorised deposit-taker or an unauthorised e-money issuer. Both are criminal, not merely unlicensed. The
exclusions that look like escape hatches (commercial agent, technical service provider, limited network) were examined
in Part 2 and none of them fit a savings pot.

What is safe:

     Ledger-only pots over the user's own balance. No funds held, nothing regulated. This is what already ships.
     Sweeping VRP into an account in the same person's name.
     Introducing users to a third-party savings product, per PERG 2.7.2-A, subject to s21 promotion approval.


Sweeping VRP — free, mandated, and it fits exactly



Mandated on the CMA9 by the CMA Retail Banking Market Investigation Order 2017. The Order remains in force as
at August 2026 — the Payments Forward Plan describes a framework that will "enable the revocation of the CMA
Order", meaning it has not been revoked. Free-of-charge open access to the sweeping VRP API is still a live obligation
on the CMA9.

The CMA's definition, from the clarification letter of 14 March 2022 signed by its Senior Director for Markets, has five
conditions:

 1      The source account is a personal current account or business current account.

 2      The destination is any account into which a domestic payment can be made by the payer's bank's direct channel.

 3      Both accounts are UK sterling accounts.

 4      Payments can be unattended — no interaction by or presence of the user at the time of payment.

 5      The transaction is between two accounts belonging to the same person or legal entity.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                       21
Permitted destinations explicitly include "cash savings accounts paying interest", alongside current accounts,
overdraft-unbundling and alternative-credit accounts, loan repayment accounts excluding mortgages, credit cards, and
e-money accounts used as current-account substitutes. Out of scope: e-commerce, cryptocurrency, gambling, FX and
international transfers — and per the OBL Q&As, also BNPL, investments, hire purchase and PCP.

   WHY THIS MATTERS MORE THAN IT LOOKS

   Round-ups, payday auto-save and pot-locking already ship as ledger entries. Sweeping VRP turns each of them
   into real money leaving the current account into the user's own savings account, unattended, with zero
   custody, zero licence and zero bank-side fee. It is the highest-integrity version of what is already built, and the
   only cost is the open banking provider's per-payment fee.


Two conditions to respect. First, OBL's guidance: "The PISP asserts it is sweeping and so would need to be able to
prove that it is if questioned" — so account ownership must be verified. NatWest states the test plainly: both accounts
must have exactly the same account holder name. Second, this is payment initiation, not account information. An
AIS-only agent registration does not cover it. You would need agent status for PIS under a principal holding PIS
permission — and a RAISP cannot be that principal, because reg 18(3) forbids a RAISP from providing any payment
service other than AIS.

Unverified and worth confirming before building: whether the CMA9 in practice accept sweeping VRP API traffic
made by a principal on behalf of a registered agent. The API relationship and certificates sit with the registered PISP;
the agent operates underneath. No authoritative source was found either way.


Commercial VRP — what changed on 2 June 2026



The UK Payments Initiative's commercial VRP scheme went live on 2 June 2026 — the first new UK payment scheme
since Faster Payments in 2008. UKPI was established in December 2025 with roughly 31 funders including
Nationwide, NatWest Group, Mastercard Open Banking Services, GoCardless, TrueLayer, Yapily, Token.io, Moneyhub
and Plaid. Trustly and Hope Macy joined as shareholders in July 2026.

Note on dates: TrueLayer in January 2026 and the Payments Forward Plan in February both projected "Q1 2026", and
Yapily's guide said end of March. The actual launch was 2 June 2026 per the FCA. Any source citing Q1 2026 is a
superseded forecast.

Wave 1 scope


 IN SCOPE                           DETAIL


 Utilities, telecoms and rail       Residential and business energy, water, broadband, mobile, train tickets.

 Regulated financial                FSCS-protected products including cash ISAs, insurance, investments, pensions, mortgage
 services                           servicers.

 E-money institutions               Providers of e-money accounts and digital wallets — i.e. unattended top-ups.

 Government                         Council tax, fixed penalty notices, court fines, resident payment plans, TfL.

 Registered charities               Charities with significant recurring donation volumes.

Excluded from Wave 1: general retail and e-commerce, and me-to-me transfers. Wave 2 (e-commerce and physical point of sale) was expected H2
2026 and is not live as at 25 August 2026.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                              22
Me-to-me sweeping is explicitly excluded from priced Wave 1 — it stays in the free, CMA-mandated lane. That is
the answer to the obvious worry that the new scheme would start charging for the savings sweep. It does not.

   THE STRATEGIC CONSEQUENCE

   Because a Bondsmith-style hub account sits in a nominee's name, funding it is not sweeping — it is a payment
   to a third party. Before June 2026 that meant a user tap for every single top-up, which is fatal for a round-ups
   product. cVRP Wave 1 fixes exactly this: "regulated financial services" and "e-money institutions" are both in
   scope, so recurring unattended funding of a partner savings account is now possible. And businesses do not need
   to be PISPs — access is through a provider.


Pricing


From OBL's commercial model paper of 9 April 2025 — modelled scenarios, not a final published rate card:


   ASPSP (bank) charge, recommended range                                                  6p – 8p per transaction

   Faster Payments charge                                                                                       £0.010

   Scheme / operator fee                                                            £0.035    (range £0.022–£0.064)


   Charged to PISPs, who may pass it to billers. Consumers are not charged.



The price is set centrally by UKPI through an independent pricing committee and is intended to hold for roughly five
years. Launch coverage was around 75% of UK current accounts. UKPI's final rate card as at August 2026 could not be
verified.


One copy fix



FSCS deposit protection rose from £85,000 to £120,000 per person per bank on 1 December 2025, confirmed by
the PRA in November. Any in-app copy still citing £85,000 is wrong.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                             23
PART 06


Apple App Store

The constraint that applies before any of the above ships, and the one nobody costs in.


The entity rule



Covered in Part 1, restated here because it is the gate: guideline 5.1.1(ix) requires financial services apps to be
submitted by a legal entity, not an individual developer; 3.2.1(viii) requires money-management apps to have the
necessary licensing and permissions in every location they are made available. The app is live, so it cleared once — but
adding bank sync changes the privacy label to Financial Info and invites a fresh reading of both clauses.

Converting an existing individual account to an Organization account requires Apple Developer Support, a D-U-N-S
number, an organization website on a matching domain, and a work email address on that domain. The process is slow.
Start it before it is on the critical path.


The good news on payments



Money moving into a savings account is not an in-app purchase. Guideline 3.1.3(e) carves out physical goods and
services consumed outside the app, and 3.1.1's IAP requirement is about unlocking content or functionality. Apple
takes no cut of a deposit. A paid subscription tier inside the app, however, must use IAP — which the existing
RevenueCat integration already handles.


What else a bank-sync re-review will look at



 5.1.1(i)    The privacy policy must name every third party that receives user data — so Stripe, and Stripe's data sources — and
             state retention and deletion policy.

 5.1.1(v)    In-app account deletion is mandatory where the app supports account creation. For a bank-linked app, deletion must
             also revoke the linked connections. This is a build item, not a policy note.

 5.1.2(i)    Explicit permission required before sharing personal data with third parties.

 1.6         Data security obligations.


Unverified: whether an Individual developer account publishing under a personal legal name attracts additional scrutiny
on a finance listing, beyond the 5.1.1(ix) clause itself.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                       24
PART 07


Cost at 300 users

Every path in this document, modelled against the same base: 300 users, two bank connections each, refreshed
daily.


  PATH                                    VERDICT                 MONTHLY                    ONE-OFF              COMMITMENT


  Salt Edge Test                           OPEN                   £0                         £0                   None
  first 100 connections


  Enable Banking                           LIVE                   Current                    £0                   Existing
  EEA users, already live


  Stripe FC                                OPEN                   £150                       £750                 None
  balances derived, not polled


  Stripe FC                                AVOID                  £1,950                     £750                 None
  balances polled daily — avoid


  Sweeping VRP                             QUOTE NEEDED           Per payment                —                    Via principal
  bank side is free; provider fee only


  cVRP Wave 1                              QUOTE NEEDED           ~10.5p/txn                 —                    Via provider
  modelled, not a rate card


  Yapily / Finexer / TrueLayer             UNPUBLISHED            Argue for                  Argue for £0         Ask
                                                                  £0–£300

  Own RAISP registration                   6 MONTHS               PII: est.                  £1,130 fee           —
                                                                  €400–2,500

  Teller                                   KYB GATED              $180                       —                    —
  US; first 100 enrolments free


  Weavr Launch                             DEAD                   £1,947                     Setup extra          B2B only


  Plaid Custom                             DEAD                   ~$2,000                    —                    Annual
  only plan available to UK customers


  Griffin Platform Banking                 DEAD                   £3,500 min                 £15,000              —


  Equifax                                  DEAD                   £2,500                     £5,000               12 months
  enterprise price anchor                                         +£1.21–5.90/conn


  Own small EMI                            NOT POSSIBLE           —                          —                    Body corporate required


Where a provider publishes no price, that is stated rather than estimated. The £0–£300 figure for Yapily, Finexer and TrueLayer is a negotiating
target derived from the gap between free tiers and the Equifax anchor, not a quoted rate.


   THE SHAPE OF IT

   A realistic first six months runs at £150/month plus a £50 incorporation — Salt Edge free at Test for UK data,
   Enable Banking already live for the EEA, Stripe Financial Connections for everything else. Nothing in that stack
   carries a commitment. Every number above £1,000 belongs to a door that is shut for reasons of product fit or
   vendor policy, not because the budget is wrong.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                                       25
PART 08


Recommended sequence

Ordered by dependency, not by importance. Steps 1 and 2 unblock everything after them.


 #       ACTION                    WHY NOW                                                     WHEN       COST


 01      Incorporate the Ltd       Gates Apple 5.1.1(ix), every provider's KYB, and any        Day 1      £50
                                   future e-money route. Resets nothing — no FCA rule
                                   keys off entity age.

 02      Request Salt Edge Test    Application info, company info, callback URLs. Two          Day 1–3    £0
         access                    business days to 100 live UK bank connections. Ask
                                   about GB coverage under Partners in the same
                                   message.

 03      Ship Stripe FC behind a   Works on the current sole-trader identity, so it does not   Week 1     £150/mo at scale
         flag                      wait on step 1. Derive balances from transactions —
                                   never poll.

 04      Start Apple               Needs D-U-N-S, matching domain, work email on that          Week 1–2   —
         Organization              domain. Slow, and it hard-blocks any savings feature
         conversion                later.

 05      Open four provider        Yapily and Salt Edge commercially, Finexer self-serve,      Week 2     —
         conversations in          TrueLayer agent route as fallback. Lead with the
         parallel                  delegated or Partners model by name to skip the
                                   licence round-trip.

 06      Email Raisin and          With the Ltd registered. These two calls are the entire     Week 2–3   —
         Bondsmith                 remaining unknown in the savings thesis; neither
                                   publishes a single commercial term.

 07      Scope sweeping VRP as     Turns shipped pots into real money movement. Free at        Week 3–4   Provider fee only
         the funding rail          the CMA9, no custody, no licence. Confirm agent pass-
                                   through with the chosen principal before building.

 08      Fix the FSCS figure and   £120,000 since 1 Dec 2025. Deletion is mandatory            Week 4     —
         ship in-app account       under 5.1.1(v) and must revoke bank connections —
         deletion                  cheaper to build now than during a review appeal.


     WHAT TO DEPRIORITISE

     Do not spend further time on GoCardless Bank Account Data, Vyne, Ozone, Neonomics, Akoya, SimpleFIN,
     open-banking.io or Klarna Kosma. Do not wait on Enable Banking for UK coverage. Do not model a small EMI.
     Do not chase Plaid's UK pricing — the restriction is documented and structural.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                 26
PART 09


Questions to put in writing

Sales teams answer vaguely by default and compliance teams repeat internal policy as if it were law. Written
questions get written answers you can hold them to.


Every account-information provider



   What is the monthly minimum, the per-connection or per-user rate, and the contract length — in numbers?
   Is there a trading-history requirement? If yes, which rule is it based on?
   Is this a PSRs 2017 reg 34 agent registration, or a delegated model where we register nothing? Who contracts with
   the end user?
   Will you onboard a UK limited company incorporated this month, with roughly 300 live users and no revenue?
   Which of the CMA9 are live for us on day one, and which require additional approval?
   What is the realistic elapsed time from signature to first production connection?


Salt Edge specifically



   Does the Partners Account Information API cover GB providers, or only EU? Your overview says "the EU" while
   Salt Edge Limited holds FCA AISP registration 822499.
   What happens commercially at connection 101 — what is the rate, and is there a step change?
   Does Test status have a time limit as well as a connection limit?


Raisin, Bondsmith, Flagstone



   Is there a minimum AUM or contract value — and is there any fixed monthly cost?
   Is the account in the customer's own name, or a nominee bare-trust structure? How does FSCS attach?
   Who approves financial promotions under s21 FSMA, and what is the turnaround on copy?
   Will you do a plain referral arrangement now, with a white-label upgrade path later?
   Can the account be funded by cVRP Wave 1, unattended?
   What is the minimum deposit and the minimum increment?


Whoever provides payment initiation



   Do the CMA9 accept sweeping VRP traffic initiated by you on behalf of a registered agent?
   What do you charge per sweeping payment, given the bank side is free under the CMA Order?
   What is your all-in cVRP Wave 1 rate, including the scheme fee?
   What ownership-verification evidence do you require to assert that a payment is sweeping?




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                       27
PART 10


Confidence register

What was checked against primary sources, and what was not. Plan against the first list; verify anything in the
second before you build on it.


Verified against primary sources



 CLAIM                                                                                               SOURCE


 Reg 34 applies to RAISPs; the refusal grounds are a closed list with no trading-history condition   SI 2017/752 r.34;
                                                                                                     SI 2017/1173 r.7


 Sole traders can be registered agents; NI numbers substitute for company numbers                    FCA Approach Doc v8
                                                                                                     §5.18, §5.25

 22,765 PSD agents; 7,919 natural persons; 2,679 registered in 2026                                  FCA register CSV,
                                                                                                     24 Aug 2026

 The RAISP application form has a sole-trader checkbox and accepts no filed accounts                 FCA RAISP form


 Two-month agent decision; register updated ~1 business day; proportionate due diligence             r.34(11); §5.30, §5.20


 An agent cannot provide AIS in its own right                                                        PERG 15 Q25A; §5.8


 RAISP: no capital, no safeguarding, £1,130 fee, three-month determination                           r.18, r.9, FCA fees


 EMI applicants must be a body corporate                                                             EMR 2011 r.6(4)


 Issuing or purporting to issue e-money without permission is criminal; two years on indictment      EMR 2011 r.63


 A trust account does not prevent e-money issuance                                                   PERG 3A.3 Q14


 Arranging and introducing deposits is outside the perimeter                                         PERG 2.7.2-A


 AISPs and RAISPs do not safeguard                                                                   PSRs r.23; EMRs r.20


 CASS 15 supplementary safeguarding regime in force 7 May 2026, no small-firm relief                 FCA PS25/12;
                                                                                                     FCA 2025/38


 cVRP launched 2 June 2026; Wave 1 categories; me-to-me and retail excluded                          FCA statement;
                                                                                                     UKPI; OBL

 CMA sweeping definition, five criteria, cash savings accounts in scope                              CMA letter,
                                                                                                     14 Mar 2022

 CMA Order still in force; free sweeping mandate intact                                              Payments Forward Plan


 Salt Edge Test = 100 live connections, 2 business days; Partners API needs no licence or eIDAS      Salt Edge docs


 Stripe FC supports GB businesses for US bank accounts; full published price list                    Stripe docs and
                                                                                                     UK pricing page


 Plaid restricts UK/EU customers to Custom plans                                                     Plaid billing docs


 Apple 5.1.1(ix), 3.2.1(viii), 3.1.3(e)                                                              App Review Guidelines


 FSCS limit £120,000 from 1 December 2025                                                            FSCS; Bank of England




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                                  28
 CLAIM                                                                                      SOURCE


 Griffin £15,000 onboarding + £3,500/mo; Weavr £1,947/mo Launch, B2B only                   Provider pricing pages


 GoCardless Bank Account Data closed to new signups                                         GoCardless;
                                                                                            multiple independent

 Enable Banking's market docs cover 30 countries, UK not among them                         Enable Banking docs




Not verified — confirm before relying on it



   Production pricing for any UK account-information provider. None publish it. Every circulating figure is a
   competitor estimate or an adjacent enterprise rate card.
   Whether any provider has actually onboarded an unincorporated sole trader for AIS. Legal capacity is settled;
   commercial precedent was not found in any case.
   Whether Salt Edge's Partners API covers GB providers, or only the EU as its overview says.
   Whether Yapily Connect is a reg 34 agent model or a TSP/outsourcing arrangement. Their public materials do
   not say.
   Whether the CMA9 accept sweeping VRP traffic via a principal on behalf of a registered agent. No
   authoritative source either way.
   Whether the FCA accepts an unincorporated sole trader as a direct RAISP applicant in practice. The form
   allows it; the FCA's RAISP page references limited companies and LLPs. Ask them directly.
   UKPI's final cVRP rate card. The 6–8p plus £0.010 plus £0.035 figures are April 2025 modelling.
   Any provider's VRP pricing. None publish a rate card. General ranges of £0.20–£0.30 flat or 0.1–0.5% circulate
   but are not attributable to a named provider's official page.
   Whether the FCA charges any fee for agent registration. Probably nil; not confirmed against FEES 3 Annex 8.
   Finexer's commercial claims. The FCA authorisation is real and checkable; the pricing and timeline claims rest
   almost entirely on their own blog.
   Stripe FC registration turnaround and questions, and whether the £1.25 verification fee recurs on reconnection
   after a broken link.
   Whether Teller accepts a UK sole trader. No country restriction in their terms, but production is not self-serve and
   nothing states it either way.
   Plaid's actual per-Item rates and Custom-plan minimum. Removed from public documentation. Third-party
   marketplace data reports a $10,000 median annual contract but does not match Plaid's documented billing units.
   TrueLayer's FRN. Sources conflict (901096 vs 793171). Check the FCA register directly.
   Fintecture's UK legal basis. Lists UK banks; only ACPR authorisation found.
   Klarna Kosma's 2026 status. Brand scrapped in 2023 but still listed in directories. Likely stale data.
   Basiq's "platform access fee" — quoted as additional to $0.50/user but never quantified.
   ICO registration and the data protection fee for a sole-trader controller in these circumstances.
   Whether an Individual developer account attracts extra App Review scrutiny on a finance listing, beyond
   guideline 5.1.1(ix) itself.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                         29
SOURCES


Citation list


Legislation and regulator



Payment Services Regulations 2017 (SI 2017/752), regs 2, 9, 17, 18, 19, 23, 34, 36 · SI 2017/1173 reg 7 · Electronic
Money Regulations 2011 (SI 2011/99), regs 2, 6, 20, 33, 34, 63 · Financial Promotion Order 2005, Schedule 1 Part 1 ·
Interpretation Act 1978, Schedule 1 · FCA Payment Services and Electronic Money — Our Approach, version 8, May
2026, chapter 5 · FCA Handbook PERG 2.7, PERG 3A.3, PERG 15.5 · FCA CASS 15, CASS 10A · FCA PS25/12,
Changes to the safeguarding regime for payments and e-money firms, 7 August 2025 · Payments and Electronic Money
(Safeguarding) Instrument 2025 (FCA 2025/38) · FCA RAISP application form and RAISP guidance page · FCA
agency models under PSD2 · FCA commercial agent exclusion; limited network exclusion · FCA application fees ·
FCA PSD Agents register CSV, 24 August 2026 · FCA statement, Open banking takes next step forward with launch of
UK Payments Initiative scheme, 2 June 2026 · FCA/PSR joint prioritisation statement on cVRP.


Government and industry bodies



CMA Retail Banking Market Investigation Order 2017 · CMA sweeping clarification letter, 14 March 2022 · Open
Banking Limited, The commercial model for cVRP Wave 1, 9 April 2025 · Open Banking Limited VRP Q&As, July
2022 · Open Banking Limited, information for EEA participants · UK Payments Initiative · HM Treasury, National
Payments Vision, November 2024 · Payments Forward Plan, 26 February 2026 · HM Treasury, Modernising Payment
Services Regulation, 14 July 2026 · Data (Use and Access) Act 2025 · FSCS deposit limit increase · Bank of England /
PRA confirmation, November 2025 · ICO international transfers guidance and UK Extension to the EU–US Data
Privacy Framework.


Providers



Salt Edge developer documentation (general v5; Partners v1) and AISP licence announcement · Yapily Connect product
and registration documentation; Yapily compliance and AISP posts · TrueLayer open banking regulation guide, data-
chain agents post, and agent-model support articles · Finexer pricing page and FCA authorisation footer · Plaid billing
documentation, pricing page, launch checklist, FCA registration blog, and commercial VRP blog · Enable Banking
market documentation, FAQ, and March 2026 changelog · Tink, Moneyhub, Bud, Token.io, Yodlee UK Open Banking
product guide · GoCardless Bank Account Data documentation and signup-disabled notice; GoCardless G-Cloud 14
rate card · Equifax G-Cloud 14 pricing document · Stripe Financial Connections documentation, UK pricing page,
transactions and balances docs, merchant terms, DPA, account activation and verification requirements · Teller pricing,
environments and developer terms · SimpleFIN Bridge · Quiltt, Akoya, MX, Method, Belvo, Basiq, Akahu pricing
pages · Griffin pricing and company facts · Bondsmith site, FAQs, product partners, and Bondsmith/Snoop end-user
terms · Snoop savings FAQs · Raisin distribution partner programme · Flagstone partner programme · Insignis · Seccl
pricing calculator · Wealthify partnerships · Weavr pricing · OpenPayd, Toqio, Modulr pricing analyses · Plum money
protections · ClearBank embedded banking FAQs and Chip Easy Access terms · NatWest sweeping/VRP support page ·
Modulr commercial VRP Wave 1 guide · OpenBankingTracker UK comparison, free-APIs guide, cVRP/UKPI guide,
Section 1033 status tracker · Apple App Store Review Guidelines and Apple Developer Program enrollment.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                           30
   PROVENANCE

   Research conducted 25 August 2026 across four parallel tracks: UK provider landscape, virtual wallet and
   custody options, UK regulatory position, and non-UK bank aggregation. Key claims were re-verified directly
   against the primary source before inclusion. Where a figure appears without a source in the body text, it is listed
   in Part 10 as unverified.




Stash AI · Bank syncing and virtual wallets · 25 August 2026                                                             31
