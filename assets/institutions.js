export const INSTITUTION_GROUPS = [
  {
    label: "Bank accounts",
    options: [
      ["bdo", "BDO Unibank"], ["bpi", "Bank of the Philippine Islands (BPI)"],
      ["metrobank", "Metrobank"], ["landbank", "LANDBANK"],
      ["chinabank", "Chinabank"], ["rcbc", "RCBC"], ["pnb", "Philippine National Bank"],
      ["security", "Security Bank"], ["unionbank", "UnionBank"], ["dbp", "Development Bank of the Philippines"],
      ["eastwest", "EastWest Bank"], ["aub", "Asia United Bank"], ["boc", "Bank of Commerce"],
      ["psbank", "PSBank"], ["maybank", "Maybank Philippines"], ["pbc", "PBCOM"]
    ]
  },
  {
    label: "Digital banking accounts",
    options: [
      ["gotyme", "GoTyme Bank"], ["maya-bank", "Maya Bank"], ["maribank", "MariBank (SeaBank)"],
      ["cimb", "CIMB Bank PH"], ["tonik", "Tonik"], ["uno", "UNO Digital Bank"],
      ["uniondigital", "UnionDigital Bank"], ["ofbank", "Overseas Filipino Bank"],
      ["ownbank", "OwnBank"]
    ]
  },
  {
    label: "Mobile wallets",
    options: [
      ["gcash", "GCash"], ["maya-wallet", "Maya Wallet"], ["grabpay", "GrabPay"],
      ["shopeepay", "ShopeePay"], ["coins", "Coins.ph"], ["palawanpay", "PalawanPay"],
      ["vybe", "BPI Vybe"]
    ]
  },
  { label: "Other sources", options: [["cash", "Cash"], ["other", "Other bank or wallet"]] }
];

const institutions = new Map(INSTITUTION_GROUPS.flatMap(group => group.options));
export const institutionName = id => institutions.get(id);
