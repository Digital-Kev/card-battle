export function HowTo({ onBack }: { onBack: () => void }) {
  return (
    <div className="setup howto">
      <button onClick={onBack}>← Menu</button>
      <h1>How to play — Squad Battle (5 v 5)</h1>
      <p>Battle Tendency has no printed rulebook; these rules were deciphered from the cards (see <code>DECISIONS.md</code> for every guess). Each side is a squad of five champions fighting with one shared deck.</p>
      <h2>Goal</h2>
      <p>Knock out all five enemy champions (reduce each one's VIT to 0). The squad whose champions all fall loses. If 80 turns pass, the side with more remaining VIT wins.</p>
      <h2>The squad</h2>
      <ul>
        <li>Pick <b>5 champions</b> whose tiers add up to <b>15 or less</b> (tier = the big number top-left of the champion card). Strong champions cost more of your budget.</li>
        <li>The first two stand in the <b>front row</b>; the other three are the <b>back row</b>. When a front champion falls, the next one steps forward.</li>
        <li>Champion VIT is scaled down (×0.4) so a five-a-side battle lasts about 15 turns each.</li>
        <li>The squad shares one <b>40-card deck</b>, one hand, one discard pile, one <b>Arena</b> slot and your <b>Boons</b>.</li>
      </ul>
      <h2>Your turn</h2>
      <ol>
        <li>You draw <b>3 cards</b> (hand limit 8; extra cards are discarded at end of turn). The side that plays second starts with 2 extra cards.</li>
        <li>Your squad gets a <b>Movement</b> pool equal to half the combined Movement stat of your living champions (rounded up). Spend it on cards — the number in the circle is a card's cost. Losing champions shrinks the pool.</li>
        <li>Play cards. <b>Every card is played by one of your champions</b>: they must meet the card's requirement (stat numbers; <code>/</code> = either stat, <code>+</code> = both) and fit the loadout (Bare Handed cards need empty hands, Melee cards need a weapon…). That is the real choice: who plays what, and on whom.</li>
        <li>Tap <b>End turn</b>. Poison, Blood Loss, perpetual effects and Arena triggers happen, then the opponent plays.</li>
      </ol>
      <h2>Playing a card</h2>
      <p>Tap a card in your hand (or drag it). Champions that can play it glow green; enemies that can be hit glow red. Tap the champion who plays it, then the target. Dropping a card straight onto an enemy champion picks the target. <b>Press-and-hold</b> (or hover / right-click) any card or champion to read it large.</p>
      <h2>Card types</h2>
      <ul>
        <li><b>Movement</b> — attacks and actions. Damage = card bonus + the best stat named on its requirement + weapon bonuses, minus the target's reductions.</li>
        <li><b>Preparation</b> — defences played <i>in response</i> when your champion is attacked (parry, block, counter…). They cost Movement you left unspent.</li>
        <li><b>Equipment</b> — stays on the champion who plays it (two hands, plus wearable slots). Guns, swords, armour, rings, cybernetics.</li>
        <li><b>Consumable</b> — one-shot or short-lived items; <b>Arena</b> — a field effect for the whole squad; <b>Boon</b> — a lasting blessing or ally.</li>
      </ul>
      <h2>Rows and reach</h2>
      <ul>
        <li>Close-range attacks (punches, kicks, swords…) can only hit <b>front-row</b> champions, and only front-row champions can make them.</li>
        <li><b>Reach, ranged, firearm, Fire, Mind and Charisma</b> attacks can be made from the back row and can hit the back row.</li>
        <li>A champion who <b>disengages</b> (Leap…) can't be hit by attacks without Reach until their next turn.</li>
      </ul>
      <h2>Status</h2>
      <ul>
        <li><b>Blood Loss</b> — at 6 counters the champion loses half their current VIT and the counters reset.</li>
        <li><b>Poison</b> — lose 2 VIT at the start of your turn until cured.</li>
        <li><b>Advantage</b> — roll two dice and keep the higher.</li>
      </ul>
      <h2>Controls</h2>
      <p>Touch: tap card → tap champion(s). Mouse: click, or drag a card onto a champion. The 📜 Log button shows every die roll and damage calculation.</p>
      <p>Pass-and-play hides the hand of whoever isn't acting behind a "pass the device" screen.</p>
    </div>
  )
}
