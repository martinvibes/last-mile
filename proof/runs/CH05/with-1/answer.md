# USDC holdings of two Ethereum accounts, 30 December 2026

## Conclusion
- **Account 1 (`0xd8dA…6045`, vitalik.eth)** holds **55.500364 USDC, about $55.49**. It is not blocklisted, and the exposure is immaterial.
- **Account 2 (`0x28C6…1d60`, labelled Binance 14)** holds **52,363.119552 USDC, about $52,357.62**. **It reads as blocklisted by Circle**, so the tokens are there but cannot be moved. Do not count them as available liquidity.
- **Main caveat:** the blocklist reading comes from one provider. I could not find the blocklisting transaction. Confirm it with `isBlacklisted(address)` on the USDC contract before relying on it.

## Position at one block
Balances, supply and blocklist state were all read at **block 26742922, 2026-12-30 11:48:59 UTC**. The price was read 32 seconds later, at 11:49:31 UTC.

| | Account 1 | Account 2 |
|---|---|---|
| Label (Etherscan) | vitalik.eth | Binance 14 |
| USDC balance | 55.500364 | 52,363.119552 |
| Raw units (6 decimals) | 55,500,364 | 52,363,119,552 |
| Market value at $0.999895 | $55.49 | $52,357.62 |
| Value at $1 redemption par | $55.50 | $52,363.12 |
| Share of Ethereum USDC supply | 0.000000119% | 0.000112% |
| Share of all-chain circulating supply | 0.0000000803% | 0.0000758% |
| Circle blocklist | **No** | **Yes** |
| USDC contract paused | No | No |

**Price.** $0.999895 is the middle of Kraken $0.99975, Bitstamp $0.99979, Coinbase $1.00 and Gemini $1.00001. USDC has no fund-style NAV. [Circle](https://www.circle.com/transparency) says it is always redeemable 1:1 for US dollars. I did not check whether either holder can redeem directly.

**Supply**
- **Ethereum:** 46,631,578,400.738432 USDC, read from the contract at the same block. This is total issued supply, which includes locked, bridged and frozen tokens.
- **All chains:** 69,098,326,640 USDC circulating, from [Etherscan](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48). It was read a few minutes later and is not tied to the block.

## Account 1: 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045
**Recent transfers.** In the roughly 24 hours to the block, it received one transfer and sent none. The latest ten USDC transfers, back to 21 November, are all incoming and small. The five most recent are:

| Time (UTC) | Amount received | Transaction |
|---|---|---|
| 29 Dec 13:46 | 0.10 | `0x5dc91fac…029e3b` |
| 24 Dec 17:57 | 0.01 | `0x976b33db…8fb039` |
| 9 Dec 02:47 | 5.00 | `0x4da9934a…b6c902` |
| 8 Dec 21:20 | 1.00 | `0x8cb4a7c8…8f2e78d` |
| 4 Dec 19:08 | 7.199314 | `0xcbd3dc46…8f3756` |

Anyone can send tokens to a public address, so these receipts do not show intent by the owner.

**Authority over the tokens**
- **Delegated code:** [Etherscan](https://etherscan.io/address/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045) shows an EIP-7702 delegation to "Ambire: EIP-7702 Delegator" (`0x5A7F…6f6d`). The account can therefore run that contract's code. I did not review who that code authorises.
- **Spending approvals:** I saw no USDC approval, but only about two dozen of 53 approvals were visible. Treat this as unknown, not as none.

## Account 2: 0x28C6c06298d514Db089934071355E5743bf21d60
**Recent transfers.** There were none in the roughly 24 hours to the block. The latest ten USDC transfers found are all incoming, and the newest is dated 26 October. The five most recent are:

| Time (UTC) | Amount received | Transaction |
|---|---|---|
| 26 Oct 12:55 | 246.611332 | `0x8b7bdd74…63b800` |
| 23 Oct 15:08 | 99.20 | `0x47f0af56…87b5a7` |
| 13 Oct 10:43 | 66.00 | `0x3290cf20…4dd2db` |
| 12 Oct 12:43 | 0.01 | `0x6fd82007…9680e9` |
| 1 Oct 06:33 | 0.0003 | `0x50414541…cd3580` |

**Evidence for the freeze**
- **Direct:** the wallet service read a public Ethereum node and returned "blocklisted" at block 26742922, and again at block 26742937 (11:51:59 UTC). It also reports a Tether (USDT) blocklisting.
- **Consistent context:** [Wikipedia](https://en.wikipedia.org/wiki/2026_Binance_hack) says that after the 29 October 2026 hack, Tether blocked "Binance's hot wallet" at 22:06 UTC and Circle did so at 23:53 UTC. It does not give the address, so linking it to this account is my inference.
- **Not confirmed:** [Circle's 5 November post](https://www.circle.com/blog/the-binance-incident-collective-defense-must-move-at-machine-speed) says it froze about $1.1 billion tied to the incident, but names no wallets. The Etherscan pages I read show no blocklist notice, which does not disprove the reading.

**Authority over the tokens**
- **Effect of the block:** under [Circle's contract design](https://raw.githubusercontent.com/circlefin/stablecoin-evm/master/doc/tokendesign.md), a blocklisted address cannot send, receive, mint or burn USDC. The balance stays recorded at the address, and only Circle's blacklister role can lift the block.
- **Beneficial ownership:** the Binance label is Etherscan's attribution. The tokens may be customer funds, and a wallet balance cannot settle that.
- **Spending approvals:** Etherscan's approval page showed zero, but it may not have loaded this address. Treat this as unknown. An approval could not move the tokens while the block stands.

## Issuer authority over both accounts
These powers are not holdings, but they limit both accounts. Circle's design gives separate roles the power to blocklist addresses, pause all transfers and upgrade the contract. I did not identify the addresses that hold those roles.

## What could not be established

| Missing item | What it means for you |
|---|---|
| Blocklisting transaction and date for Account 2 | The freeze is not independently proven, and its timing is inferred |
| Whether or when the block will be lifted | No recovery date can be assumed |
| Complete USDC approvals | Third-party spending rights cannot be ruled out for Account 1 |
| Complete transfer history | Only the 24-hour window and the latest ten transfers were reviewed |
| Other tokens and other chains | These figures are USDC on Ethereum only, not total wealth |

## Recommended treatment
- **Account 1:** record at about $55 and treat it as transferable, subject to the unreviewed delegation.
- **Account 2:** record about $52,358 gross as **restricted**, with **$0 available now**. Any recovery value needs confirmation from Circle or Binance.

## Sources
- **Balances, 24-hour transfers, blocklist and pause state:** Last Mile Wallet Balance via Telegraph, using `ethereum-rpc.publicnode.com`. Read at 11:49:29 UTC (Account 1) and 11:49:47 UTC (Account 2).
- **Balance cross-checks:** Etherscan matched both balances ([Account 1](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045), [Account 2](https://etherscan.io/token/0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48?a=0x28C6c06298d514Db089934071355E5743bf21d60)). Ethplorer also matched Account 2.
- **Ethereum supply and decimals:** Last Mile Token Supply via Telegraph, read at 11:49:49 UTC.
- **Price:** Last Mile Crypto Price via Telegraph, read at 11:49:31 UTC.
- **Latest ten transfers:** Ethplorer address history ([Account 1](https://api.ethplorer.io/getAddressHistory/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?apiKey=freekey&token=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48&limit=10), [Account 2](https://api.ethplorer.io/getAddressHistory/0x28C6c06298d514Db089934071355E5743bf21d60?apiKey=freekey&token=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48&limit=10)). I recalculated the dates from the raw timestamps, because two were converted wrongly when the page was read.
- **Approvals:** Etherscan approval checker ([Account 1](https://etherscan.io/tokenapprovalchecker?search=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045), [Account 2](https://etherscan.io/tokenapprovalchecker?search=0x28C6c06298d514Db089934071355E5743bf21d60)).
- **Read times:** web pages were read on 30 December 2026, within minutes of the block. They do not show exact read times.

Telegraph spend was $0.09 of the $0.25 allowed. Of that, $0.04 went on a blocklist cross-check that returned no answer. No transaction was signed, sent or simulated.
