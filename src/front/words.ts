/** What people read on the front page: each service as a name, the question it answers, and what its example is about. */
export type Words = { id: string; name: string; question: string; example: string };

const w = (id: string, name: string, question: string, example: string): Words => ({ id, name, question, example });

export const groups: { title: string; services: Words[] }[] = [
  { title: 'Companies and payments', services: [
    w('sanctions', 'Sanctions', 'Is this person, company, ship or crypto address on a US, UK, EU or UN sanctions list?', 'Igor Sechin'),
    w('vendor', 'Vendors', 'Is this supplier a real company, and is its VAT number valid?', 'Google Ireland'),
    w('company', 'Companies', 'Is this company active, and what is its registered name?', 'Equinor'),
    w('invoice', 'Invoices', 'Does this invoice agree with the ledger, and if not, why?', 'two amounts that differ'),
    w('purchase-order', 'Purchase orders', 'Is this order on the public contract register?', 'a US federal order'),
    w('currency', 'Exchange rates', 'What is this amount worth in another currency?', '100 dollars in euros'),
  ] },
  { title: 'Blockchains', services: [
    w('contract-audit', 'Smart contracts', 'Does this contract have a known fault, and who can change it?', 'the USDT contract'),
    w('wallet', 'Wallets', 'What does this wallet hold right now?', 'vitalik.eth'),
    w('transaction', 'Transactions', 'Did this transaction go through, and what did it move?', 'an Ethereum transaction'),
    w('token-supply', 'Token supply', 'How much of this token exists?', 'USDC'),
    w('validator', 'Validators', 'Is this Ethereum validator doing its job?', 'validator 206'),
    w('crypto-price', 'Coin prices', 'What is this coin worth in dollars?', 'bitcoin'),
  ] },
  { title: 'Websites and security', services: [
    w('ssl', 'Certificates', 'Is this site’s security certificate valid today?', 'github.com'),
    w('dns', 'DNS records', 'What do this domain’s public records say?', 'google.com'),
    w('email-security', 'Email security', 'Could someone forge mail from this domain?', 'google.com'),
    w('cve', 'Vulnerability scores', 'How serious is this published vulnerability?', 'Log4Shell'),
    w('vuln-triage', 'Patch order', 'Should this vulnerability be patched now, soon or later?', 'Log4Shell'),
  ] },
  { title: 'Weather and economy', services: [
    w('temperature', 'Temperature', 'How warm is it there right now?', 'London'),
    w('forecast', 'Forecasts', 'What will the weather do over the next hours or days?', 'London'),
    w('unemployment', 'Unemployment', 'What share of the workforce was out of work that year?', 'Nigeria in 2024'),
  ] },
  { title: 'Whole tasks', services: [
    w('task-boss', 'Do a task', 'Can this whole task be done, with every step checked?', '250 dollars in euros'),
    w('task-check', 'Check a result', 'Does this result do what the task asked?', 'a small sum'),
  ] },
];
