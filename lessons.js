// Edit or add modules here. Lesson text stays on the server and is only sent
// to students with an active subscription. Paragraphs are plain text.
module.exports = [
  { id: 1, title: 'What the forex market is', summary: 'Currencies, pairs and who trades them.', body: [
    'Forex (foreign exchange) is the market where one currency is exchanged for another. Banks, companies, governments and individual traders all take part.',
    'Currencies are quoted in pairs. In EUR/USD, the euro is the base currency and the US dollar is the quote currency. A price of 1.1000 means one euro costs 1.10 dollars.',
    'Buying a pair means you expect the base currency to rise against the quote currency. Selling means you expect it to fall.'] },
  { id: 2, title: 'Pips, lots and spread', summary: 'How price movement is measured and what trading costs.', body: [
    'For most pairs a pip is the fourth decimal place (0.0001). For pairs quoted in Japanese yen it is the second (0.01).',
    'A standard lot is 100,000 units of the base currency, a mini lot 10,000 and a micro lot 1,000. On EUR/USD, one pip on a micro lot is worth about $0.10.',
    'The spread is the gap between the buying price and the selling price. It is a cost you pay on every trade.'] },
  { id: 3, title: 'Leverage and margin', summary: 'Why small deposits can lose money quickly.', body: [
    'Leverage lets you control a large position with a small deposit, called margin. At 1:100, $10 of margin controls $1,000.',
    'Leverage multiplies losses exactly as much as gains. At 1:100, a 1% move against you wipes out the margin on that position.',
    'If your account falls below the broker’s required level, your positions may be closed automatically.'] },
  { id: 4, title: 'Reading a candlestick chart', summary: 'Open, high, low, close and trend.', body: [
    'Each candle shows four prices for a period: open, high, low and close. The body spans open to close; the thin wicks reach the high and low.',
    'An uptrend is a series of higher highs and higher lows. A downtrend is a series of lower highs and lower lows.',
    'Support is an area where falling prices have often paused. Resistance is where rising prices have often paused. Neither is guaranteed to hold.'] },
  { id: 5, title: 'Risk management', summary: 'Protecting your capital before chasing profit.', body: [
    'Decide your exit before you enter. A stop-loss order closes the trade at a chosen price, although fast markets can fill it at a worse one.',
    'Many traders risk no more than 1% of their account on one trade. With $200, that is $2.',
    'Practise on a demo account first. Avoid anyone who promises guaranteed returns, and check that a broker is properly regulated before sending money.'] },
];
