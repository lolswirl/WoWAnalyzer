import type { JSX } from 'react';
import SPELLS from 'common/SPELLS';
import Analyzer, { Options, SELECTED_PLAYER } from 'parser/core/Analyzer';
import Events, { ApplyBuffEvent, CastEvent, HealEvent, RemoveBuffEvent } from 'parser/core/Events';
import {
  hasNonCastRemNearCast,
  isFromRenewingMist,
  isPandemicOnlyRemCast,
} from '../../normalizers/CastLinkNormalizer';
import { NON_CAST_REM_NEAR_CAST_BUFFER_MS } from '../../normalizers/EventLinks/EventLinkConstants';
import { formatPercentage } from 'common/format';
import Statistic from 'parser/ui/Statistic';
import STATISTIC_CATEGORY from 'parser/ui/STATISTIC_CATEGORY';
import STATISTIC_ORDER from 'parser/ui/STATISTIC_ORDER';
import BoringSpellValueText from 'parser/ui/BoringSpellValueText';
import { explanationAndDataSubsection } from 'interface/guide/components/ExplanationRow';
import { TALENTS_MONK } from 'common/TALENTS';
import { SpellLink } from 'interface';
import { RoundedPanel } from 'interface/guide/components/GuideDivs';
import { GUIDE_CORE_EXPLANATION_PERCENT } from '../../Guide';
import REMGraph from '../features/REMGraph';
import CastEfficiencyBar from 'parser/ui/CastEfficiencyBar';
import { GapHighlight } from 'parser/ui/CooldownBar';
import Vivify from './Vivify';

class RenewingMist extends Analyzer {
  static dependencies = {
    remGraph: REMGraph,
    vivify: Vivify,
  };
  currentRenewingMists = 0;
  totalHealing = 0;
  totalOverhealing = 0;
  totalAbsorbs = 0;
  gustsHealing = 0;
  healingHits = 0;
  casts = 0;
  pandemicOnlyCasts = 0;
  unavoidablePandemicOnlyCasts = 0;
  protected vivify!: Vivify;
  protected remGraph!: REMGraph;

  constructor(options: Options) {
    super(options);
    this.addEventListener(
      Events.heal.by(SELECTED_PLAYER).spell(SPELLS.GUSTS_OF_MISTS),
      this.handleGustsOfMists,
    );
    this.addEventListener(
      Events.heal.by(SELECTED_PLAYER).spell(SPELLS.RENEWING_MIST_HEAL),
      this.handleRenewingMist,
    );
    this.addEventListener(
      Events.applybuff.by(SELECTED_PLAYER).spell(SPELLS.RENEWING_MIST_HEAL),
      this.onApplyRem,
    );
    this.addEventListener(
      Events.removebuff.by(SELECTED_PLAYER).spell(SPELLS.RENEWING_MIST_HEAL),
      this.onRemoveRem,
    );
    this.addEventListener(
      Events.cast.by(SELECTED_PLAYER).spell(SPELLS.RENEWING_MIST_CAST),
      this.onCast,
    );
  }

  onCast(event: CastEvent) {
    this.casts += 1;
    if (!isPandemicOnlyRemCast(event)) {
      return;
    }
    if (hasNonCastRemNearCast(event)) {
      this.unavoidablePandemicOnlyCasts += 1;
    } else {
      this.pandemicOnlyCasts += 1;
    }
  }

  onApplyRem(event: ApplyBuffEvent) {
    this.currentRenewingMists += 1;
  }

  onRemoveRem(event: RemoveBuffEvent) {
    this.currentRenewingMists -= 1;
  }

  handleGustsOfMists(event: HealEvent) {
    if (isFromRenewingMist(event)) {
      this.gustsHealing += (event.amount || 0) + (event.absorbed || 0);
    }
  }

  handleRenewingMist(event: HealEvent) {
    this.totalHealing += event.amount || 0;
    this.totalOverhealing += event.overheal || 0;
    this.totalAbsorbs += event.absorbed || 0;
    this.healingHits += 1;
  }

  /** Guide subsection describing the proper usage of ReM */
  get guideSubsection(): JSX.Element {
    const explanation = (
      <p>
        <b>
          <SpellLink spell={SPELLS.RENEWING_MIST_CAST} />
        </b>{' '}
        is your primary healing spell. You can use it on any target and it will either stay on the
        target, jump targets if the chosen target has a{' '}
        <SpellLink spell={SPELLS.RENEWING_MIST_CAST} /> and there are players in range, or pandemic
        if there are no players to jump to in range. Using{' '}
        <SpellLink spell={SPELLS.RENEWING_MIST_CAST} /> as much as possible is extremely important
        due to its synergy with <SpellLink spell={SPELLS.VIVIFY} />,{' '}
        <SpellLink spell={TALENTS_MONK.RISING_MIST_TALENT} />,{' '}
        <SpellLink spell={TALENTS_MONK.DANCING_MISTS_TALENT} />, and{' '}
        <SpellLink spell={TALENTS_MONK.MISTY_PEAKS_TALENT} />.
      </p>
    );

    const data = (
      <div>
        <RoundedPanel>
          <strong>
            <SpellLink spell={SPELLS.RENEWING_MIST_CAST} /> cast efficiency
          </strong>
          {this.subStatistic()}
        </RoundedPanel>
      </div>
    );

    return explanationAndDataSubsection(explanation, data, GUIDE_CORE_EXPLANATION_PERCENT);
  }

  /** Guide subsection describing the proper usage of Renewing Mist */
  subStatistic() {
    return (
      <CastEfficiencyBar
        spell={SPELLS.RENEWING_MIST_CAST}
        gapHighlightMode={GapHighlight.FullCooldown}
        minimizeIcons
        slimLines
        useThresholds
      />
    );
  }

  statistic() {
    return (
      <Statistic
        position={STATISTIC_ORDER.OPTIONAL(1)}
        size="flexible"
        category={STATISTIC_CATEGORY.GENERAL}
        tooltip={
          <>
            <div>
              Casts on a target that already had <SpellLink spell={SPELLS.RENEWING_MIST_CAST} />{' '}
              with no one in range to jump to, so it only refreshed the duration.
            </div>
            <div>
              {this.unavoidablePandemicOnlyCasts} more were not counted because a{' '}
              <SpellLink spell={SPELLS.RENEWING_MIST_CAST} /> bounce or proc was applied within{' '}
              {NON_CAST_REM_NEAR_CAST_BUFFER_MS}ms of the cast and likely took the last open target.
            </div>
          </>
        }
      >
        <BoringSpellValueText spell={SPELLS.RENEWING_MIST_CAST}>
          <div>
            {this.pandemicOnlyCasts} <small>pandemic only casts</small>
          </div>
          <div>
            {formatPercentage(this.pandemicOnlyCasts / (this.casts || 1), 0)}%{' '}
            <small>of {this.casts} casts</small>
          </div>
        </BoringSpellValueText>
      </Statistic>
    );
  }
}

export default RenewingMist;
