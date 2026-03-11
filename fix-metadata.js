const {
  Connection,
  clusterApiUrl,
  Keypair,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} = require("@solana/web3.js");
const { createCreateMetadataAccountV3Instruction } = require("@metaplex-foundation/mpl-token-metadata");
const fs = require("fs");

// We need to use the raw instruction approach since the mint already exists
// and we need the Metadata PDA

const NETWORK = "devnet";
const MINT = "9mgsokj4HoDXngy2owU7AFKNaR1NNZTLx2PBxvdx2Nak";
const WALLET_PATH = "/mnt/c/Users/turke/.gemini/antigravity/solana-wallet.json";

const TOKEN_METADATA_PROGRAM_ID = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");

async function main() {
  const walletData = JSON.parse(fs.readFileSync(WALLET_PATH, "utf-8"));
  const payer = Keypair.fromSecretKey(Uint8Array.from(walletData));
  const connection = new Connection(clusterApiUrl(NETWORK), "confirmed");
  const mint = new PublicKey(MINT);

  console.log("Adding metadata to existing mint...");
  console.log(`Mint: ${MINT}`);
  console.log(`Authority: ${payer.publicKey.toBase58()}`);

  // Derive metadata PDA
  const [metadataPDA] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("metadata"),
      TOKEN_METADATA_PROGRAM_ID.toBuffer(),
      mint.toBuffer(),
    ],
    TOKEN_METADATA_PROGRAM_ID
  );
  console.log(`Metadata PDA: ${metadataPDA.toBase58()}`);

  // Check if metadata already exists
  const metadataAccount = await connection.getAccountInfo(metadataPDA);
  if (metadataAccount) {
    console.log("Metadata already exists! Skipping.");
    return;
  }

  // Build the instruction manually using borsh serialization
  // CreateMetadataAccountV3 instruction
  const dataV2 = {
    name: "GODOT",
    symbol: "GODOT",
    uri: "https://hice-bot.github.io/godot-assets/metadata.json",
    sellerFeeBasisPoints: 0,
    creators: null,
    collection: null,
    uses: null,
  };

  // Serialize CreateMetadataAccountV3 instruction data
  // Discriminator: 33 (CreateMetadataAccountV3)
  function serializeString(str) {
    const buf = Buffer.from(str);
    const len = Buffer.alloc(4);
    len.writeUInt32LE(buf.length);
    return Buffer.concat([len, buf]);
  }

  const instructionData = Buffer.concat([
    Buffer.from([33]), // CreateMetadataAccountV3
    // DataV2
    serializeString(dataV2.name),
    serializeString(dataV2.symbol),
    serializeString(dataV2.uri),
    Buffer.from(new Uint16Array([dataV2.sellerFeeBasisPoints]).buffer), // u16
    Buffer.from([0]), // Option<Vec<Creator>> = None
    Buffer.from([0]), // Option<Collection> = None
    Buffer.from([0]), // Option<Uses> = None
    // isMutable
    Buffer.from([1]), // true
    // collectionDetails: Option<CollectionDetails> = None
    Buffer.from([0]),
  ]);

  const keys = [
    { pubkey: metadataPDA, isSigner: false, isWritable: true },       // metadata
    { pubkey: mint, isSigner: false, isWritable: false },              // mint
    { pubkey: payer.publicKey, isSigner: true, isWritable: false },    // mint authority
    { pubkey: payer.publicKey, isSigner: true, isWritable: true },     // payer
    { pubkey: payer.publicKey, isSigner: false, isWritable: false },   // update authority
    { pubkey: new PublicKey("11111111111111111111111111111111"), isSigner: false, isWritable: false }, // system program
    { pubkey: new PublicKey("SysvarRent111111111111111111111111111111111"), isSigner: false, isWritable: false }, // rent (legacy)
  ];

  const tx = new Transaction().add({
    programId: TOKEN_METADATA_PROGRAM_ID,
    keys,
    data: instructionData,
  });

  try {
    const sig = await sendAndConfirmTransaction(connection, tx, [payer]);
    console.log(`\nMetadata created successfully!`);
    console.log(`Signature: ${sig}`);
    console.log(`Solscan: https://solscan.io/tx/${sig}?cluster=devnet`);
  } catch (err) {
    console.error("Failed:", err.message);
    if (err.logs) {
      console.log("Logs:", err.logs);
    }
  }
}

main().catch(console.error);
