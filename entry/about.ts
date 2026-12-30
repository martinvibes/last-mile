/** What the records cannot say about a service: which missions it serves, what a caller can decide with it, what it does not do, and why a recorded answer differs. */
export type About = { missions: string[]; use: string; limits: string[]; misses?: string };

export const ABOUT: Record<string, About> = {
  'crypto-price': {
    missions: ['asset-management', 'personal-agent', 'exchange'],
    use: 'An agent can value a payment or a holding in dollars without trusting one exchange: it gets the middle price, each exchange\'s own price and the time of each.',
    limits: ['A current price, not a past one, and not an offer to trade.', 'A small coin that none of the four exchanges lists comes from CoinGecko alone, and the answer says so.'],
  },
  currency: {
    missions: ['business-commerce', 'stablecoin'],
    use: 'An agent can put an invoice, a budget or a stablecoin payment into another currency with the central bank rate and the live market side by side.',
    limits: ['Current rates only. A past date is not used, and the answer says so.', 'The reference rate is published once each working day. Banks and card companies add their own margin.'],
  },
  temperature: {
    missions: ['resources-and-agriculture', 'personal-agent'],
    use: 'An agent can act on the temperature at a place now, with the nearest airport\'s own reading beside it as a check.',
    limits: ['A weather service\'s value for the current minute, not a thermometer at the exact spot.'],
  },
  forecast: {
    missions: ['resources-and-agriculture', 'personal-agent'],
    use: 'An agent can decide whether to send a crew or start field work: for airports the answer adds gusts, visibility, thunderstorms and official warnings, each with its report time.',
    limits: ['One forecast model (MET Norway) for most places. No chance of rain is given where the source has none.', 'A briefing aid. It does not replace the official briefing a pilot must take.'],
  },
  cve: {
    missions: ['model-economy'],
    use: 'A security agent can read how serious a known weakness is, from the official database, and see when the maker of the software scored it differently.',
    limits: ['CVSS version 4 is used only where no version 3 score exists, and the answer names the version.', 'CVE numbers only; other kinds of advisory number are refused.'],
    misses: 'For CVE-2020-1472 the comparison source holds the software maker\'s score, 5.5. The service gives the US database\'s own score, 10, and names the maker\'s 5.5 in the same answer.',
  },
  ssl: {
    missions: ['model-economy', 'consumer-platform'],
    use: 'An agent can check that a site\'s certificate is genuine, current and not withdrawn before it sends anything there.',
    limits: ['Checks the chain against Mozilla\'s list of authorities, the name, the dates and withdrawal. It does not judge the site itself.', 'Private and local addresses are refused.'],
  },
  dns: {
    missions: ['model-economy'],
    use: 'An agent can find where a domain points, who receives its mail and what its owner has published, and can tell "no such record" from "the lookup failed".',
    limits: ['Reads public DNS as two large resolvers see it. Names that exist only inside a private network are not visible.'],
  },
  unemployment: {
    missions: ['institutional-markets', 'commodities', 'asset-management', 'business-commerce'],
    use: 'An agent can compare labour markets with one consistent yearly series for most countries of the world.',
    limits: ['This indicator only. A request for inflation or GDP is refused by name.', 'Yearly figures. National offices may publish different ones because they count differently.'],
  },
  wallet: {
    missions: ['web3-defi', 'stablecoin'],
    use: 'An agent can see whether a wallet can cover a payment before it is prepared, at a stated block, on eleven networks.',
    limits: ['One coin or token for each question.', 'A balance does not show who controls the wallet, and tokens can still be frozen by their issuer.'],
  },
  transaction: {
    missions: ['web3-defi', 'stablecoin'],
    use: 'An agent can check what a payment really did: whether it succeeded, who paid whom, how much, and which tokens moved.',
    limits: ['The hash must be looked up on the right chain. When it is not found there, the answer says so and claims nothing else.'],
  },
  'token-supply': {
    missions: ['exchange', 'stablecoin', 'web3-defi'],
    use: 'An agent can read how many units of a token exist now, from the contract itself at a stated block, and see how that differs from the count over all chains.',
    limits: ['One chain for each question. Locked and bridged tokens are counted.', 'Coins without a contract come from CoinGecko or CoinPaprika, and the answer names which.'],
  },
  sanctions: {
    missions: ['stablecoin', 'legal', 'business-commerce', 'institutional-markets', 'exchange', 'commodities', 'conflict-intelligence'],
    use: 'An agent can screen a counterparty on four official lists at once and see the entry number, the score of the match, what the listing restricts and how old each list is.',
    limits: ['Names, and addresses the lists themselves publish. It does not follow money or find linked addresses.', 'The EU list covers asset freezes, not the separate annexes on finance and trade.', 'A screening aid, not legal advice. A close name is shown as a possible match for a person to decide.'],
  },
  vendor: {
    missions: ['business-commerce'],
    use: 'An agent can check a new supplier before the first payment: the VAT number, the name it is registered to, the company register and four sanctions lists in one answer.',
    limits: ['VAT numbers of EU countries and Northern Ireland only.', 'When a national register is down the answer says so. It never calls such a number invalid.', 'A valid number shows that a business is registered, not that it is solvent.'],
  },
  'contract-audit': {
    missions: ['web3-defi', 'exchange'],
    use: 'An agent can learn who can mint, freeze, pause or upgrade a token, and which known faults its code has, with function and line, before money goes in.',
    limits: ['An automated check, not a full audit by a person. It cannot see mistakes in the business logic.', 'On 71 public test contracts kept aside while the rules were written, it pointed at the right place for 60 of 71 labelled faults.', 'Only published source code can be read line by line. Otherwise it reads the bytecode and says so.'],
    misses: 'One labelled denial-of-service loop was not found. For USDC the comparison source says no new tokens can be made; the service says they can, because the contract has a minter role.',
  },
  'email-security': {
    missions: ['business-commerce', 'model-economy'],
    use: 'An agent can tell whether a forged invoice in a supplier\'s name would be stopped, from the domain\'s own published rules.',
    limits: ['Reads DNS records only, not a particular message.', 'DKIM keys sit under names only the owner knows, so a key can exist that is not found.'],
  },
  'vuln-triage': {
    missions: ['model-economy', 'web3-defi'],
    use: 'A security agent can rank a list of weaknesses by what attackers are really using, not by score alone.',
    limits: ['It does not know how exposed or important your own system is.'],
    misses: 'Both differ from the comparison source on the score only. The service gives the US database\'s own score (10 and 9.8); the comparison holds the software maker\'s (5.5 and 9.1). The answer on known attacks is the same in both.',
  },
  validator: {
    missions: ['asset-management', 'mining-and-power'],
    use: 'An agent can check a staking provider\'s claim: balance, status, any slashing and the share of possible rewards earned, read from the beacon chain at a stated slot.',
    limits: ['Performance covers about the last 20 minutes. Uptime over weeks needs an indexer, which this service does not use.', 'Validator numbers only, not public keys.'],
  },
  company: {
    missions: ['business-commerce', 'legal', 'institutional-markets', 'commodities', 'asset-management'],
    use: 'An agent can settle which legal company it is dealing with: registered name, number, address, start date and whether it is still active.',
    limits: ['National registers of Norway, France, Czechia, Finland and Ireland. Elsewhere the global LEI register is used, which lacks most small companies.', 'Several companies can share a name. The answer then lists them and picks none.'],
  },
  invoice: {
    missions: ['business-commerce'],
    use: 'An agent can find why an invoice and a ledger disagree, to the cent, and name the likely cause, such as two swapped digits or a double posting.',
    limits: ['Compares only the figures sent. It does not open an accounting system or check that the invoice is genuine.', 'What is sent is never logged.'],
  },
  'purchase-order': {
    missions: ['business-commerce'],
    use: 'An agent can check a purchase order against the public contract register, or check a private order\'s own record for the wrong vendor, a broken limit or a wrong sum.',
    limits: ['Only US federal and Australian Government orders can be looked up by number.', 'US defence orders appear up to 90 days late.', 'What is sent is never logged.'],
  },
  'task-boss': {
    missions: ['model-economy', 'personal-agent'],
    use: 'An agent can hand over a whole small job and get the finished result with a checklist, live facts, and a plain list of what could not be done.',
    limits: ['Uses an AI model (OpenAI) to read the task and write the result. Sums, counts and the final status are decided by code.', 'One answer must be ready within a minute, so very long jobs come back as partly done.', 'It never sends money, messages or orders.'],
  },
  'task-check': {
    missions: ['model-economy', 'personal-agent', 'autonomous-systems', 'science-engineering', 'stablecoin'],
    use: 'An agent can test another agent\'s work before paying for it: each requirement is listed with its evidence, and sums and counts are redone in code.',
    limits: ['Uses an AI model (OpenAI) for what cannot be counted or looked up.', 'What is sent is never logged.'],
  },
};
