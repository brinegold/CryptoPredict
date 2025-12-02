"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowUp, ArrowDown, Clock, TrendingUp, Trophy, Users, DollarSign, Settings } from "lucide-react";
import { verifyAdminPassword } from "./actions";

// Types
interface Trade {
  id: number;
  direction: "up" | "down";
  amount: number;
  multiplier: number;
  result: "win" | "loss" | "pending";
  profit: number;
  timestamp: Date;
  startPrice: number;
  endPrice: number;
  market: string;
}

interface Player {
  id: string;
  name: string;
  avatar: string;
  direction: "up" | "down";
  amount: number;
  isBot: boolean;
}

interface Market {
  symbol: string;
  name: string;
  price: number;
  active: boolean;
}

interface AdminSettings {
  outcomeMode: "exchange" | "highest_wager"; // Option A or B
  secretControl: boolean;
  secretOutcome: "up" | "down" | null;
  adminFeePercent: number;
  referralBonusPercent: number;
}

// Note: Real prices are fetched from CoinMarketCap via our API route

const MARKETS: Market[] = [
  { symbol: "BTC/USDT", name: "Bitcoin", price: 110775.32, active: true },
  { symbol: "ETH/USDT", name: "Ethereum", price: 3450.25, active: true },
  { symbol: "SOL/USDT", name: "Solana", price: 245.80, active: true },
  { symbol: "BNB/USDT", name: "BNB", price: 685.40, active: true },
  { symbol: "TRX/USDT", name: "Tron", price: 0.2845, active: true },
  { symbol: "TON/USDT", name: "Toncoin", price: 5.67, active: true },
];

const MIN_BET = 0.1;
const MAX_BET = 50000;
const BETTING_PHASE_DURATION = 15; // seconds
const RESULTS_PHASE_DURATION = 20; // seconds

// Fetch real price from CoinMarketCap via our API route
async function fetchRealPrice(symbol: string): Promise<number | null> {
  try {
    const response = await fetch(`/api/price?symbol=${encodeURIComponent(symbol)}`);

    if (!response.ok) {
      console.error('Price API error:', response.status);
      return null;
    }

    const data = await response.json();
    return data.price || null;
  } catch (error) {
    console.error('Error fetching price:', error);
    return null;
  }
}

export default function Home() {
  // Refs for counters to avoid race conditions
  const tradeIdCounterRef = useRef(0);
  const playerIdCounterRef = useRef(0);
  const startPriceRef = useRef<number>(MARKETS[0].price);
  const currentPriceRef = useRef<number>(MARKETS[0].price);
  const activeTradeRef = useRef<Trade | null>(null);
  const upTotalRef = useRef<number>(0);
  const downTotalRef = useRef<number>(0);
  const adminSettingsRef = useRef<AdminSettings>({
    outcomeMode: "exchange",
    secretControl: false,
    secretOutcome: null,
    adminFeePercent: 2,
    referralBonusPercent: 15,
  });

  // State
  const [selectedMarket, setSelectedMarket] = useState<Market>(MARKETS[0]);
  const [betAmount, setBetAmount] = useState<string>("1");
  const [currentPrice, setCurrentPrice] = useState<number>(selectedMarket.price);
  const [startPrice, setStartPrice] = useState<number>(selectedMarket.price);
  const [countdown, setCountdown] = useState<number>(BETTING_PHASE_DURATION);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [balance, setBalance] = useState<number>(1000);
  const [priceHistory, setPriceHistory] = useState<number[]>([selectedMarket.price]);
  const [activeTrade, setActiveTrade] = useState<Trade | null>(null);
  const [gamePhase, setGamePhase] = useState<"betting" | "results">("betting");
  const [upPlayers, setUpPlayers] = useState<Player[]>([]);
  const [downPlayers, setDownPlayers] = useState<Player[]>([]);
  const [showAdminPanel, setShowAdminPanel] = useState<boolean>(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [adminPassword, setAdminPassword] = useState<string>("");
  const [loginError, setLoginError] = useState<string>("");
  const [isLoginLoading, setIsLoginLoading] = useState<boolean>(false);
  const [referralCode, setReferralCode] = useState<string>("USER123");
  const [totalDeposited, setTotalDeposited] = useState<number>(0);
  const [referralEarnings, setReferralEarnings] = useState<number>(0);
  const [usingRealPrices, setUsingRealPrices] = useState<boolean>(true);

  // Admin Settings
  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    outcomeMode: "exchange",
    secretControl: false,
    secretOutcome: null,
    adminFeePercent: 2,
    referralBonusPercent: 15,
  });

  // Calculate pool totals
  const upTotal = upPlayers.reduce((sum, p) => sum + p.amount, 0) +
    (activeTrade?.direction === "up" ? activeTrade.amount : 0);
  const downTotal = downPlayers.reduce((sum, p) => sum + p.amount, 0) +
    (activeTrade?.direction === "down" ? activeTrade.amount : 0);
  const totalPool = upTotal + downTotal;

  // Calculate dynamic odds (1.8 - 2.0 based on pool distribution)
  const calculateOdds = (direction: "up" | "down"): number => {
    if (totalPool === 0) return 1.95;

    const thisPool = direction === "up" ? upTotal : downTotal;
    const otherPool = direction === "up" ? downTotal : upTotal;

    if (thisPool === 0) return 2.0;
    if (otherPool === 0) return 1.8;

    // More imbalanced pool = lower odds for the heavy side
    const ratio = otherPool / thisPool;
    const odds = Math.min(2.0, Math.max(1.8, 1.8 + (ratio * 0.2)));
    return Math.round(odds * 100) / 100;
  };

  const upOdds = calculateOdds("up");
  const downOdds = calculateOdds("down");

  // Update refs when state changes
  useEffect(() => {
    currentPriceRef.current = currentPrice;
    activeTradeRef.current = activeTrade;
    upTotalRef.current = upTotal;
    downTotalRef.current = downTotal;
    adminSettingsRef.current = adminSettings;
  }, [currentPrice, activeTrade, upTotal, downTotal, adminSettings]);

  // Fetch initial price when market changes or on component mount
  useEffect(() => {
    const fetchInitialPrice = async () => {
      const realPrice = await fetchRealPrice(selectedMarket.symbol);
      if (realPrice !== null) {
        setCurrentPrice(realPrice);
        setStartPrice(realPrice);
        currentPriceRef.current = realPrice;
        startPriceRef.current = realPrice;
        setPriceHistory([realPrice]);
        setUsingRealPrices(true);
      } else {
        // Fallback to default market price if API fails
        setCurrentPrice(selectedMarket.price);
        setStartPrice(selectedMarket.price);
        currentPriceRef.current = selectedMarket.price;
        startPriceRef.current = selectedMarket.price;
        setPriceHistory([selectedMarket.price]);
        setUsingRealPrices(false);
      }
    };

    fetchInitialPrice();
  }, [selectedMarket]);

  // Fetch real prices from CoinMarketCap continuously (both betting and results phases)
  useEffect(() => {
    let failedAttempts = 0;
    const maxFailedAttempts = 3;

    // Fetch price immediately
    const updatePrice = async () => {
      const realPrice = await fetchRealPrice(selectedMarket.symbol);
      if (realPrice !== null) {
        setCurrentPrice(realPrice);
        currentPriceRef.current = realPrice;
        setPriceHistory((hist) => [...hist.slice(-50), realPrice]);
        failedAttempts = 0; // Reset on success
        setUsingRealPrices(true);
      } else {
        failedAttempts++;

        // Fallback to simulated price changes if API consistently fails
        if (failedAttempts >= maxFailedAttempts) {
          setUsingRealPrices(false);
          setCurrentPrice((prev) => {
            const change = (Math.random() - 0.5) * (selectedMarket.price * 0.001);
            const newPrice = prev + change;
            const rounded = Number(newPrice.toFixed(selectedMarket.symbol.includes("TRX") || selectedMarket.symbol.includes("TON") ? 4 : 2));
            currentPriceRef.current = rounded;
            setPriceHistory((hist) => [...hist.slice(-50), rounded]);
            return rounded;
          });
        }
      }
    };

    updatePrice(); // Initial fetch

    // Fetch every 1 second continuously for real-time price updates
    const interval = setInterval(updatePrice, 10000);

    return () => clearInterval(interval);
  }, [selectedMarket]);

  // Add bots during betting phase
  useEffect(() => {
    if (gamePhase === "betting" && countdown > 5) {
      const botInterval = setInterval(() => {
        if (Math.random() > 0.7) { // 30% chance to add bot
          playerIdCounterRef.current += 1;
          const botAmount = Math.random() * 100 + 10;
          const botDirection = Math.random() > 0.5 ? "up" : "down";
          const uniqueId = `bot-${playerIdCounterRef.current}`;
          const bot: Player = {
            id: uniqueId,
            name: `Bot${Math.floor(Math.random() * 9999)}`,
            avatar: "bot",
            direction: botDirection,
            amount: Math.round(botAmount * 100) / 100,
            isBot: true
          };

          if (botDirection === "up") {
            setUpPlayers(prev => [...prev, bot]);
          } else {
            setDownPlayers(prev => [...prev, bot]);
          }
        }
      }, 2000);

      return () => clearInterval(botInterval);
    }
  }, [gamePhase, countdown]);

  // Countdown timer and game phases
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (gamePhase === "betting") {
            // Betting phase ended, start results phase
            // Lock the start price now using ref
            const lockPrice = currentPriceRef.current;
            startPriceRef.current = lockPrice;
            setStartPrice(lockPrice);
            setGamePhase("results");
            return RESULTS_PHASE_DURATION;
          } else if (gamePhase === "results") {
            // Results phase ended, resolve the round
            // Use refs to get current values
            const finalPrice = currentPriceRef.current;
            const roundStartPrice = startPriceRef.current;
            const trade = activeTradeRef.current;
            const upAmount = upTotalRef.current;
            const downAmount = downTotalRef.current;

            // Determine if price went up or down
            let priceWentUp = finalPrice > roundStartPrice;

            // Admin secret control override
            const settings = adminSettingsRef.current;
            if (settings.secretControl && settings.secretOutcome) {
              priceWentUp = settings.secretOutcome === "up";
            } else if (settings.outcomeMode === "highest_wager") {
              priceWentUp = downAmount > upAmount;
            }

            // Resolve active trade
            if (trade) {
              const isBuy = trade.direction === "up";
              const isSell = trade.direction === "down";
              const payoutMultiplier = trade.multiplier;

              let exitResult: "win" | "loss" | "break-even" = "loss";
              let pnl = 0;

              if ((isBuy && priceWentUp) || (isSell && !priceWentUp)) {
                exitResult = "win";
                pnl = trade.amount * (payoutMultiplier - 1);
                setBalance((prev) => prev + trade.amount + pnl);
              } else if (finalPrice === roundStartPrice) {
                exitResult = "break-even";
                pnl = 0;
                setBalance((prev) => prev + trade.amount);
              } else {
                exitResult = "loss";
                pnl = -trade.amount;
              }

              const updatedTrade: Trade = {
                ...trade,
                result: exitResult === "break-even" ? "loss" : exitResult,
                profit: pnl,
                endPrice: finalPrice
              };

              setTrades((prev) => [updatedTrade, ...prev.slice(0, 19)]);

              const message = exitResult === "win"
                ? `✅ You won! Profit: +$${pnl.toFixed(2)}`
                : exitResult === "break-even"
                  ? `⚖️ Trade ended break even`
                  : `❌ You lost $${trade.amount.toFixed(2)}`;

              console.log(message);
              setActiveTrade(null);
              activeTradeRef.current = null;
            }

            // Clear players for new round
            setUpPlayers([]);
            setDownPlayers([]);
            // Start new betting phase
            setGamePhase("betting");
            return BETTING_PHASE_DURATION;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [gamePhase]); // Only gamePhase to keep dependency array stable

  const placeTrade = (direction: "up" | "down") => {
    if (gamePhase !== "betting") {
      alert("Wait for next round!");
      return;
    }

    const amount = parseFloat(betAmount);
    if (isNaN(amount) || amount < MIN_BET || amount > MAX_BET) {
      alert(`Bet must be between $${MIN_BET} and $${MAX_BET}`);
      return;
    }

    if (amount > balance) {
      alert("Insufficient balance");
      return;
    }

    const odds = direction === "up" ? upOdds : downOdds;

    // Use ref-based counters to avoid race conditions
    tradeIdCounterRef.current += 1;
    playerIdCounterRef.current += 1;

    const newTradeId = tradeIdCounterRef.current;
    const newPlayerId = playerIdCounterRef.current;

    const newTrade: Trade = {
      id: newTradeId,
      direction,
      amount,
      multiplier: odds,
      result: "pending",
      profit: 0,
      timestamp: new Date(),
      startPrice: currentPrice,
      endPrice: 0,
      market: selectedMarket.symbol
    };

    setActiveTrade(newTrade);
    setBalance((prevBalance) => prevBalance - amount);

    const player: Player = {
      id: `player-${newPlayerId}`,
      name: "You",
      avatar: "user",
      direction,
      amount,
      isBot: false
    };

    if (direction === "up") {
      setUpPlayers(prev => [...prev, player]);
    } else {
      setDownPlayers(prev => [...prev, player]);
    }
  };

  const handleDeposit = (amount: number) => {
    setBalance(prev => prev + amount);
    setTotalDeposited(prev => prev + amount);
    // Simulate referral bonus
    const referralBonus = amount * (adminSettings.referralBonusPercent / 100);
    setReferralEarnings(prev => prev + referralBonus);
  };

  const handleWithdrawal = (amount: number) => {
    if (amount < 1) {
      alert("Minimum withdrawal is $1");
      return;
    }
    const fee = amount * 0.01; // 1% fee
    const netAmount = amount - fee;
    if (balance >= amount) {
      setBalance(prev => prev - amount);
      alert(`Withdrawal successful! You received $${netAmount.toFixed(2)} (Fee: $${fee.toFixed(2)})`);
    }
  };

  const multiplyBet = (multiplier: number) => {
    const current = parseFloat(betAmount) || 0;
    const newAmount = Math.min(MAX_BET, Math.max(MIN_BET, current * multiplier));
    setBetAmount(newAmount.toFixed(2));
  };

  const handleAdminLogin = async () => {
    setLoginError("");
    setIsLoginLoading(true);
    const isValid = await verifyAdminPassword(adminPassword);
    setIsLoginLoading(false);

    if (isValid) {
      setIsAdminAuthenticated(true);
      setShowLoginModal(false);
      setShowAdminPanel(true);
      setAdminPassword("");
    } else {
      setLoginError("Invalid password. Please try again.");
    }
  };

  const handleAdminButtonClick = () => {
    if (isAdminAuthenticated) {
      setShowAdminPanel(!showAdminPanel);
    } else {
      setShowLoginModal(true);
    }
  };

  const priceChange = currentPrice - startPrice;
  const priceChangePercent = startPrice > 0 ? ((priceChange / startPrice) * 100).toFixed(4) : "0.0000";
  const priceChangePercentNum = startPrice > 0 ? (priceChange / startPrice) * 100 : 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <div className="max-w-[1830px] mx-auto px-4 py-4">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
              <TrendingUp className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Up & Down Trading</h1>
              <p className="text-sm text-gray-400">
                {gamePhase === "betting" ? "🟢 Betting Phase (15s)" : "🔴 Results Phase (20s)"} • Dynamic Odds 1.8x - 2.0x
              </p>
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <div className="bg-slate-800/50 backdrop-blur-sm px-6 py-3 rounded-xl border border-slate-700">
              <div className="text-sm text-gray-400">Your Balance</div>
              <div className="text-2xl font-bold text-green-400">${balance.toFixed(2)}</div>
            </div>
            <Button
              onClick={handleAdminButtonClick}
              variant="outline"
              className="border-slate-700 hover:bg-slate-700"
            >
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Login Modal */}
        {showLoginModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-slate-800 rounded-2xl p-8 border border-slate-700 max-w-md w-full mx-4 shadow-2xl">
              <h2 className="text-2xl font-bold mb-2 text-yellow-400">🔐 Admin Login</h2>
              <p className="text-sm text-gray-400 mb-6">Enter admin password to access control panel</p>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-2">Password</label>
                  <Input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleAdminLogin();
                      }
                    }}
                    placeholder="Enter admin password"
                    className="w-full bg-slate-900 border-slate-700 text-white"
                    autoFocus
                  />
                </div>

                {loginError && (
                  <div className="bg-red-500/20 border border-red-500 rounded-lg p-3 text-red-400 text-sm">
                    {loginError}
                  </div>
                )}

                <div className="flex gap-3">
                  <Button
                    onClick={handleAdminLogin}
                    disabled={isLoginLoading}
                    className="flex-1 bg-yellow-500 hover:bg-yellow-600 text-black font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoginLoading ? (
                      <>
                        <span className="inline-block animate-spin mr-2">⏳</span>
                        Logging in...
                      </>
                    ) : (
                      "Login"
                    )}
                  </Button>
                  <Button
                    onClick={() => {
                      setShowLoginModal(false);
                      setAdminPassword("");
                      setLoginError("");
                    }}
                    variant="outline"
                    className="flex-1 border-slate-700 hover:bg-slate-700"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Admin Panel */}
        {showAdminPanel && (
          <div className="mb-6 bg-slate-800/80 backdrop-blur-sm rounded-2xl p-6 border border-yellow-500/50">
            <h2 className="text-xl font-bold mb-4 text-yellow-400">⚙️ Admin Control Panel</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm mb-2">Outcome Mode:</label>
                <select
                  value={adminSettings.outcomeMode}
                  onChange={(e) => setAdminSettings({ ...adminSettings, outcomeMode: e.target.value as "exchange" | "highest_wager" })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2"
                >
                  <option value="exchange">Option A: Real Exchange Prices</option>
                  <option value="highest_wager">Option B: Highest Wager Loses</option>
                </select>
              </div>
              <div>
                <label className="block text-sm mb-2">Secret Control:</label>
                <div className="flex gap-2">
                  <Button
                    onClick={() => setAdminSettings({ ...adminSettings, secretControl: !adminSettings.secretControl })}
                    variant={adminSettings.secretControl ? "default" : "outline"}
                    className="flex-1"
                  >
                    {adminSettings.secretControl ? "ON" : "OFF"}
                  </Button>
                  {adminSettings.secretControl && (
                    <>
                      <Button
                        onClick={() => setAdminSettings({ ...adminSettings, secretOutcome: "up" })}
                        variant={adminSettings.secretOutcome === "up" ? "default" : "outline"}
                        className="flex-1 bg-green-600"
                      >
                        Force UP
                      </Button>
                      <Button
                        onClick={() => setAdminSettings({ ...adminSettings, secretOutcome: "down" })}
                        variant={adminSettings.secretOutcome === "down" ? "default" : "outline"}
                        className="flex-1 bg-red-600"
                      >
                        Force DOWN
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-sm mb-2">Admin Fee: {adminSettings.adminFeePercent}%</label>
                <Input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={adminSettings.adminFeePercent}
                  onChange={(e) => setAdminSettings({ ...adminSettings, adminFeePercent: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm mb-2">Referral Bonus: {adminSettings.referralBonusPercent}%</label>
                <Input
                  type="range"
                  min="0"
                  max="25"
                  step="1"
                  value={adminSettings.referralBonusPercent}
                  onChange={(e) => setAdminSettings({ ...adminSettings, referralBonusPercent: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          </div>
        )}

        {/* Market Selector */}
        <div className="mb-6 bg-slate-800/50 backdrop-blur-sm rounded-2xl p-4 border border-slate-700">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-400">Select Market</h3>
            {/* Price Source Indicator */}
            <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold ${usingRealPrices
              ? "bg-green-500/20 text-green-400"
              : "bg-yellow-500/20 text-yellow-400"
              }`}>
              <div className={`w-2 h-2 rounded-full ${usingRealPrices ? "bg-green-400" : "bg-yellow-400"
                }`}></div>
              {usingRealPrices ? "Live Prices (CMC)" : "Simulated Prices"}
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto">
            {MARKETS.map((market) => (
              <button
                key={market.symbol}
                onClick={() => {
                  setSelectedMarket(market);
                  setCurrentPrice(market.price);
                  setStartPrice(market.price);
                  setPriceHistory([market.price]);
                }}
                className={`px-6 py-3 rounded-xl font-semibold whitespace-nowrap transition-all ${selectedMarket.symbol === market.symbol
                  ? "bg-blue-500 text-white"
                  : "bg-slate-700 text-gray-300 hover:bg-slate-600"
                  }`}
              >
                {market.symbol}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Main Trading Panel */}
          <div className="xl:col-span-2 space-y-6">
            {/* Phase Display & Timer */}
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
              <div className="flex items-center gap-6">
                {/* Up Side */}
                <div className="flex-1">
                  <div className="text-right">
                    <h4 className="text-sm text-gray-400 mb-1">Your Investment</h4>
                    <p className="text-xl font-bold text-green-400 mb-2">
                      ${activeTrade?.direction === "up" ? activeTrade.amount.toFixed(2) : "0.00"}
                    </p>
                    <h4 className="text-sm text-gray-400 mb-1">Potential Return</h4>
                    <p className="text-xl font-bold text-green-400 mb-2">
                      ${activeTrade?.direction === "up" ? (activeTrade.amount * upOdds).toFixed(2) : "0.00"}
                    </p>
                  </div>
                  <div className="flex justify-end mt-3">
                    <span className="px-4 py-2 rounded-full text-lg font-bold bg-green-500/20 text-green-400">
                      UP {upOdds}x
                    </span>
                  </div>
                </div>

                {/* Phase Timer */}
                <div className="relative">
                  <div className={`w-36 h-36 rounded-full border-8 flex items-center justify-center ${gamePhase === "betting" ? "border-blue-500" : "border-yellow-500"
                    }`}>
                    <div className="text-center">
                      {gamePhase === "betting" ? (
                        <>
                          <Clock className="w-8 h-8 mx-auto mb-1 text-blue-400" />
                          <div className="text-4xl font-bold">{countdown}s</div>
                          <div className="text-xs text-gray-400">BETTING</div>
                        </>
                      ) : (
                        <>
                          <TrendingUp className="w-8 h-8 mx-auto mb-1 text-yellow-400" />
                          <div className="text-4xl font-bold">{countdown}s</div>
                          <div className="text-xs text-gray-400">RESULTS</div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Down Side */}
                <div className="flex-1">
                  <div className="text-left">
                    <h4 className="text-sm text-gray-400 mb-1">Your Investment</h4>
                    <p className="text-xl font-bold text-red-400 mb-2">
                      ${activeTrade?.direction === "down" ? activeTrade.amount.toFixed(2) : "0.00"}
                    </p>
                    <h4 className="text-sm text-gray-400 mb-1">Potential Return</h4>
                    <p className="text-xl font-bold text-red-400 mb-2">
                      ${activeTrade?.direction === "down" ? (activeTrade.amount * downOdds).toFixed(2) : "0.00"}
                    </p>
                  </div>
                  <div className="flex justify-start mt-3">
                    <span className="px-4 py-2 rounded-full text-lg font-bold bg-red-500/20 text-red-400">
                      DOWN {downOdds}x
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Price Chart */}
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
              <div className="mb-4 flex justify-between items-center">
                <div>
                  <div className="text-sm text-gray-400">Start Price</div>
                  <div className="text-2xl font-bold text-blue-400">${startPrice.toFixed(selectedMarket.symbol.includes("TRX") || selectedMarket.symbol.includes("TON") ? 4 : 2)}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-gray-400">Current Price</div>
                  <div className={`text-3xl font-bold ${priceChange >= 0 ? "text-green-400" : "text-red-400"}`}>
                    ${currentPrice.toFixed(selectedMarket.symbol.includes("TRX") || selectedMarket.symbol.includes("TON") ? 4 : 2)}
                  </div>
                  <div className={`text-sm ${priceChange >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {priceChange >= 0 ? "+" : ""}{priceChange.toFixed(selectedMarket.symbol.includes("TRX") || selectedMarket.symbol.includes("TON") ? 4 : 2)} ({priceChangePercent}%)
                  </div>
                </div>
                <div>
                  <div className="text-sm text-gray-400">Pool</div>
                  <div className="text-2xl font-bold text-purple-400">${totalPool.toFixed(2)}</div>
                  <div className="text-xs text-gray-400">Admin: {adminSettings.adminFeePercent}%</div>
                </div>
              </div>

              {/* Chart - Animated Line Chart */}
              <div className="h-48 bg-slate-900/50 rounded-xl p-4 relative overflow-hidden">
                {/* Price trend indicator */}
                <div className="absolute top-2 left-2 z-10 flex items-center gap-2 bg-slate-800/80 px-3 py-1 rounded-full backdrop-blur-sm">
                  <div className={`w-2 h-2 rounded-full ${priceChange >= 0 ? "bg-green-400" : "bg-red-400"}`}></div>
                  <span className={`text-xs font-semibold ${priceChange >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {priceChange >= 0 ? "↗" : "↘"} {Math.abs(priceChangePercentNum).toFixed(2)}%
                  </span>
                </div>

                <svg
                  viewBox="0 0 1000 200"
                  className="w-full h-full"
                  preserveAspectRatio="none"
                >
                  <defs>
                    {/* Gradient for the line */}
                    <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor={priceChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity="0.8" />
                      <stop offset="100%" stopColor={priceChange >= 0 ? "#22d3ee" : "#f97316"} stopOpacity="1" />
                    </linearGradient>

                    {/* Gradient for the area fill */}
                    <linearGradient id="areaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor={priceChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity="0.4" />
                      <stop offset="100%" stopColor={priceChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity="0.05" />
                    </linearGradient>

                    {/* Glow filter for the line */}
                    <filter id="glow">
                      <feGaussianBlur stdDeviation="3" result="coloredBlur" />
                      <feMerge>
                        <feMergeNode in="coloredBlur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Grid lines */}
                  {[0, 1, 2, 3, 4].map((i) => (
                    <line
                      key={`grid-${i}`}
                      x1="0"
                      y1={i * 50}
                      x2="1000"
                      y2={i * 50}
                      stroke="rgba(148, 163, 184, 0.1)"
                      strokeWidth="1"
                    />
                  ))}

                  {(() => {
                    const data = priceHistory.slice(-50);
                    if (data.length === 0) return null;

                    const maxPrice = Math.max(...data);
                    const minPrice = Math.min(...data);
                    const range = maxPrice - minPrice || 1;
                    const padding = 10;

                    // Calculate points for the line
                    const points = data.map((price, index) => {
                      const x = (index / (data.length - 1 || 1)) * 1000;
                      const y = 200 - padding - ((price - minPrice) / range) * (200 - 2 * padding);
                      return `${x},${y}`;
                    }).join(' ');

                    // Create path for area fill
                    const areaPath = data.length > 0 ? `
                      M 0,200
                      L ${data.map((price, index) => {
                      const x = (index / (data.length - 1 || 1)) * 1000;
                      const y = 200 - padding - ((price - minPrice) / range) * (200 - 2 * padding);
                      return `${x},${y}`;
                    }).join(' L ')}
                      L 1000,200
                      Z
                    ` : '';

                    return (
                      <g>
                        {/* Area fill */}
                        <path
                          d={areaPath}
                          fill="url(#areaGradient)"
                        />

                        {/* Main line with glow */}
                        <polyline
                          points={points}
                          fill="none"
                          stroke="url(#lineGradient)"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter="url(#glow)"
                        />

                        {/* Dots on data points */}
                        {data.map((price, index) => {
                          const x = (index / (data.length - 1 || 1)) * 1000;
                          const y = 200 - padding - ((price - minPrice) / range) * (200 - 2 * padding);

                          // Only show dots for every 5th point to avoid clutter
                          if (index % 5 !== 0 && index !== data.length - 1) return null;

                          return (
                            <circle
                              key={`dot-${index}`}
                              cx={x}
                              cy={y}
                              r={index === data.length - 1 ? "5" : "3"}
                              fill={index === data.length - 1 ? (priceChange >= 0 ? "#10b981" : "#ef4444") : "rgba(255,255,255,0.5)"}
                              stroke={index === data.length - 1 ? "#fff" : "none"}
                              strokeWidth={index === data.length - 1 ? "2" : "0"}
                            />
                          );
                        })}
                      </g>
                    );
                  })()}
                </svg>
              </div>
            </div>

            {/* Betting Panel */}
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
              <div className="mb-4">
                <label className="text-sm text-gray-400 mb-2 block">
                  Bet Amount (Min: ${MIN_BET} - Max: ${MAX_BET.toLocaleString()})
                </label>
                <div className="flex gap-2 mb-2">
                  <Input
                    type="number"
                    value={betAmount}
                    onChange={(e) => setBetAmount(e.target.value)}
                    className="flex-1 bg-slate-900 border-slate-600 text-white text-xl h-14"
                    placeholder="0.00"
                    min={MIN_BET}
                    max={MAX_BET}
                    step="0.1"
                  />
                  <Button
                    variant="outline"
                    onClick={() => multiplyBet(0.5)}
                    className="border-slate-600 hover:bg-slate-700 h-14 px-4"
                  >
                    ÷2
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => multiplyBet(2)}
                    className="border-slate-600 hover:bg-slate-700 h-14 px-4"
                  >
                    ×2
                  </Button>
                </div>
                <div className="flex gap-2">
                  {[0.1, 1, 10, 100].map((amount) => (
                    <Button
                      key={amount}
                      variant="ghost"
                      onClick={() => setBetAmount(amount.toString())}
                      className="flex-1 bg-slate-900 hover:bg-slate-700"
                    >
                      ${amount}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="relative flex gap-2 h-20">
                <Button
                  onClick={() => placeTrade("up")}
                  disabled={!!activeTrade || gamePhase !== "betting"}
                  className="flex-1 h-full text-2xl font-bold bg-gradient-to-br from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 disabled:opacity-50 disabled:cursor-not-allowed transform skew-x-3"
                >
                  <div className="flex items-center gap-3 -skew-x-3">
                    <ArrowUp className="w-8 h-8" />
                    <span>UP {upOdds}x</span>
                  </div>
                </Button>
                <Button
                  onClick={() => placeTrade("down")}
                  disabled={!!activeTrade || gamePhase !== "betting"}
                  className="flex-1 h-full text-2xl font-bold bg-gradient-to-br from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 disabled:opacity-50 disabled:cursor-not-allowed transform -skew-x-3"
                >
                  <div className="flex items-center gap-3 skew-x-3">
                    <span>DOWN {downOdds}x</span>
                    <ArrowDown className="w-8 h-8" />
                  </div>
                </Button>
              </div>

              {/* Active Trade Display */}
              {activeTrade && (
                <div className="mt-4 p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {activeTrade.direction === "up" ? (
                        <ArrowUp className="w-5 h-5 text-green-400" />
                      ) : (
                        <ArrowDown className="w-5 h-5 text-red-400" />
                      )}
                      <span className="font-semibold">
                        {activeTrade.direction.toUpperCase()} • ${activeTrade.amount.toFixed(2)} @ {activeTrade.multiplier}x
                      </span>
                    </div>
                    <span className="text-blue-400 font-bold">
                      Potential: ${(activeTrade.amount * activeTrade.multiplier).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* Results Phase Message */}
              {gamePhase === "results" && !activeTrade && (
                <div className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl text-center">
                  <p className="text-yellow-400 font-semibold">
                    ⏳ Results Phase - Betting closed for this round
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Wait {countdown}s for next betting round
                  </p>
                </div>
              )}
            </div>

            {/* Deposit/Withdrawal */}
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
              <h3 className="text-xl font-bold mb-4">💰 Deposit / Withdrawal</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-400 mb-2">Deposit (USDT BSC/TON) • 0% Fee</p>
                  <div className="flex gap-2">
                    <Button onClick={() => handleDeposit(10)} className="flex-1 bg-green-600 hover:bg-green-700">
                      +$10
                    </Button>
                    <Button onClick={() => handleDeposit(100)} className="flex-1 bg-green-600 hover:bg-green-700">
                      +$100
                    </Button>
                  </div>
                </div>
                <div>
                  <p className="text-sm text-gray-400 mb-2">Withdraw (Min: $1) • 1% Fee</p>
                  <Button onClick={() => handleWithdrawal(balance)} className="w-full bg-red-600 hover:bg-red-700">
                    Withdraw All
                  </Button>
                </div>
              </div>
              <div className="mt-4 p-3 bg-purple-500/10 rounded-lg">
                <p className="text-sm">
                  🎁 Referral Code: <span className="font-bold text-purple-400">{referralCode}</span>
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Referral Earnings: ${referralEarnings.toFixed(2)} ({adminSettings.referralBonusPercent}% on deposits)
                </p>
              </div>
            </div>
          </div>

          {/* Right Sidebar */}
          <div className="xl:col-span-1 space-y-6">
            {/* Players Panel */}
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Users className="w-5 h-5" />
                Live Players ({upPlayers.length + downPlayers.length})
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {/* Up Players */}
                <div>
                  <div className="text-center mb-3">
                    <div className="w-12 h-12 bg-green-500/20 rounded-full mx-auto mb-2 flex items-center justify-center">
                      <ArrowUp className="w-6 h-6 text-green-400" />
                    </div>
                    <div className="text-lg font-semibold">Up</div>
                    <div className="text-2xl font-bold text-green-400">{upPlayers.length}</div>
                    <div className="text-xl font-bold mt-1">${upTotal.toFixed(2)}</div>
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {upPlayers.slice(-10).reverse().map((player) => (
                      <div key={player.id} className="text-xs bg-green-500/10 rounded px-2 py-1 flex justify-between">
                        <span className={player.isBot ? "text-gray-500" : "text-green-400"}>{player.name}</span>
                        <span>${player.amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Down Players */}
                <div>
                  <div className="text-center mb-3">
                    <div className="w-12 h-12 bg-red-500/20 rounded-full mx-auto mb-2 flex items-center justify-center">
                      <ArrowDown className="w-6 h-6 text-red-400" />
                    </div>
                    <div className="text-lg font-semibold">Down</div>
                    <div className="text-2xl font-bold text-red-400">{downPlayers.length}</div>
                    <div className="text-xl font-bold mt-1">${downTotal.toFixed(2)}</div>
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {downPlayers.slice(-10).reverse().map((player) => (
                      <div key={player.id} className="text-xs bg-red-500/10 rounded px-2 py-1 flex justify-between">
                        <span className={player.isBot ? "text-gray-500" : "text-red-400"}>{player.name}</span>
                        <span>${player.amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Trade History */}
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-400" />
                Your History
              </h3>
              <div className="space-y-3 max-h-[500px] overflow-y-auto">
                {trades.length === 0 ? (
                  <div className="text-center text-gray-500 py-8">No trades yet</div>
                ) : (
                  trades.map((trade) => (
                    <div
                      key={trade.id}
                      className={`p-4 rounded-xl border ${trade.result === "win"
                        ? "bg-green-500/10 border-green-500/30"
                        : "bg-red-500/10 border-red-500/30"
                        }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <div className="flex items-center gap-2">
                            {trade.direction === "up" ? (
                              <ArrowUp className="w-4 h-4 text-green-400" />
                            ) : (
                              <ArrowDown className="w-4 h-4 text-red-400" />
                            )}
                            <span className="font-semibold uppercase text-sm">{trade.direction}</span>
                            <span className="text-xs text-gray-400">{trade.market}</span>
                          </div>
                          <div className="text-xs text-gray-400 mt-1">
                            ${trade.amount} @ {trade.multiplier}x
                          </div>
                        </div>
                        <span
                          className={`font-bold text-lg ${trade.result === "win" ? "text-green-400" : "text-red-400"
                            }`}
                        >
                          {trade.result === "win" ? "+" : ""}${trade.profit.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
