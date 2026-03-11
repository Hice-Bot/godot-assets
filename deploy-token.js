const {
  Connection,
  clusterApiUrl,
  Keypair,
  Transaction,
  SystemProgram,
  sendAndConfirmTransaction,
  PublicKey,
} = require("@solana/web3.js");
const {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  transfer,
  getMint,
} = require("@solana/spl-token");
const { createUmi } = require("@metaplex-foundation/umi-bundle-defaults");
const {
  createV1,
  TokenStandard,
} = require("@metaplex-foundation/mpl-token-metadata");
const {
  fromWeb3JsKeypair,
  fromWeb3JsPublicKey,
} = require("@metaplex-foundation/umi-web3js-adapters");
const { keypairIdentity, publicKey } = require("@metaplex-foundation/umi");
const fs = require("fs");

// ─── Configuration ───────────────────────────────────────────────
const NETWORK = "devnet";
const TOKEN_NAME = "GODOT";
const TOKEN_SYMBOL = "GODOT";
const TOKEN_URI = "https://hice-bot.github.io/godot-assets/metadata.json";
const DECIMALS = 9;
const TOTAL_SUPPLY = 1_000_000_000; // 1 billion
const VERIFICATION_ADDRESS = "dqwK5Ahk7X384Yss3xo3ucA1uzEQmwjELGzfXNHVYDe";

// Wallet path
const WALLET_PATH = "/mnt/c/Users/turke/.gemini/antigravity/solana-wallet.json";

async function main() {
  console.log("═══════════════════════════════════════════════════");
  console.log("  $GODOT Token Deployment — Devnet");
  console.log("  \"Waiting for Godot... and the pump.\"");
  console.log("═══════════════════════════════════════════════════\n");

  // Load wallet
  const walletData = JSON.parse(fs.readFileSync(WALLET_PATH, "utf-8"));
  const payer = Keypair.fromSecretKey(Uint8Array.from(walletData));
  console.log(`Wallet: ${payer.publicKey.toBase58()}`);

  // Connect
  const connection = new Connection(clusterApiUrl(NETWORK), "confirmed");
  const balance = await connection.getBalance(payer.publicKey);
  console.log(`Balance: ${balance / 1e9} SOL on ${NETWORK}`);

  if (balance < 0.05 * 1e9) {
    console.log("Insufficient balance! Requesting airdrop...");
    const sig = await connection.requestAirdrop(payer.publicKey, 1e9);
    await connection.confirmTransaction(sig);
    console.log("Airdrop received: 1 SOL");
  }

  // ── Step 1: Create Mint ──────────────────────────────────────
  console.log("\n[1/5] Creating token mint...");
  const mint = await createMint(
    connection,
    payer,
    payer.publicKey, // mint authority
    payer.publicKey, // freeze authority
    DECIMALS
  );
  console.log(`  Mint address: ${mint.toBase58()}`);

  // ── Step 2: Wait for propagation ─────────────────────────────
  console.log("\n[2/5] Waiting 10s for network propagation...");
  await new Promise((resolve) => setTimeout(resolve, 10000));

  // ── Step 3: Create Metadata (using Umi + createV1) ───────────
  console.log("\n[3/5] Creating token metadata...");
  try {
    const umi = createUmi(clusterApiUrl(NETWORK));
    const umiKeypair = fromWeb3JsKeypair(payer);
    umi.use(keypairIdentity(umiKeypair));

    await createV1(umi, {
      mint: fromWeb3JsPublicKey(mint),
      authority: umi.identity,
      name: TOKEN_NAME,
      symbol: TOKEN_SYMBOL,
      uri: TOKEN_URI,
      sellerFeeBasisPoints: { basisPoints: 0n, identifier: "%" , decimals: 2 },
      tokenStandard: TokenStandard.Fungible,
    }).sendAndConfirm(umi);

    console.log("  Metadata created successfully!");
  } catch (err) {
    console.error("  Metadata creation failed:", err.message);
    console.log("  Continuing without on-chain metadata...");
  }

  // ── Step 4: Mint Supply ──────────────────────────────────────
  console.log("\n[4/5] Minting total supply...");
  const tokenAccount = await getOrCreateAssociatedTokenAccount(
    connection,
    payer,
    mint,
    payer.publicKey
  );
  console.log(`  Token account: ${tokenAccount.address.toBase58()}`);

  const mintAmount = BigInt(TOTAL_SUPPLY) * BigInt(10 ** DECIMALS);
  await mintTo(
    connection,
    payer,
    mint,
    tokenAccount.address,
    payer,
    mintAmount
  );
  console.log(`  Minted ${TOTAL_SUPPLY.toLocaleString()} $GODOT`);

  // ── Step 5: Verification Transfer ────────────────────────────
  console.log("\n[5/5] Sending 1 $GODOT to verification address...");
  try {
    const verifyPubkey = new PublicKey(VERIFICATION_ADDRESS);
    const destAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mint,
      verifyPubkey
    );

    await transfer(
      connection,
      payer,
      tokenAccount.address,
      destAccount.address,
      payer,
      BigInt(1) * BigInt(10 ** DECIMALS)
    );
    console.log(`  Sent 1 $GODOT to ${VERIFICATION_ADDRESS}`);
  } catch (err) {
    console.error("  Verification transfer failed:", err.message);
  }

  // ── Summary ──────────────────────────────────────────────────
  console.log("\n═══════════════════════════════════════════════════");
  console.log("  DEPLOYMENT COMPLETE!");
  console.log("═══════════════════════════════════════════════════");
  console.log(`  Token: ${TOKEN_NAME} ($${TOKEN_SYMBOL})`);
  console.log(`  Mint:  ${mint.toBase58()}`);
  console.log(`  Supply: ${TOTAL_SUPPLY.toLocaleString()} tokens`);
  console.log(`  Network: ${NETWORK}`);
  console.log(`  Explorer: https://solscan.io/token/${mint.toBase58()}?cluster=devnet`);
  console.log(`  Metadata: ${TOKEN_URI}`);
  console.log("═══════════════════════════════════════════════════");
  console.log('  "Let\'s go." "We can\'t." "Why not?" "We\'re waiting for Godot."');
  console.log("═══════════════════════════════════════════════════");
}

main().catch(console.error);
