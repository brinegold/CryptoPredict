import { NextRequest, NextResponse } from 'next/server';

const CMC_API_KEY = "230764129bcc4334aaec990e1f5d67f8";
const CMC_API_URL = "https://pro-api.coinmarketcap.com/v1/cryptocurrency/quotes/latest";

const CMC_SYMBOL_MAP: Record<string, string> = {
  "BTC/USDT": "BTC",
  "ETH/USDT": "ETH",
  "SOL/USDT": "SOL",
  "BNB/USDT": "BNB",
  "TRX/USDT": "TRX",
  "TON/USDT": "TON",
};

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const symbol = searchParams.get('symbol');

  if (!symbol) {
    return NextResponse.json({ error: 'Symbol is required' }, { status: 400 });
  }

  const cmcSymbol = CMC_SYMBOL_MAP[symbol];
  if (!cmcSymbol) {
    return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 });
  }

  try {
    const response = await fetch(
      `${CMC_API_URL}?symbol=${cmcSymbol}&convert=USD`,
      {
        headers: {
          'X-CMC_PRO_API_KEY': CMC_API_KEY,
        },
      }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: `CMC API error: ${response.status}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    const price = data.data[cmcSymbol]?.quote?.USD?.price;

    if (!price) {
      return NextResponse.json({ error: 'Price not found' }, { status: 404 });
    }

    const decimals = symbol.includes("TRX") || symbol.includes("TON") ? 4 : 2;
    const roundedPrice = Number(price.toFixed(decimals));

    return NextResponse.json({ 
      symbol, 
      price: roundedPrice,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error fetching price from CoinMarketCap:', error);
    return NextResponse.json(
      { error: 'Failed to fetch price' },
      { status: 500 }
    );
  }
}

