import {
  BILLBOARD_COLORS,
  BILLBOARD_MAX_BRAND,
  BILLBOARD_MAX_DAYS,
  BILLBOARD_MAX_LINE,
  BILLBOARD_SITES,
  BILLBOARD_THEMES,
  sampleBillboard,
  type BillboardCampaign,
  type BillboardId,
} from '../shared/billboards.ts';

const label = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function billboardDirectory(
  campaigns: BillboardCampaign[] | undefined,
  admin: boolean,
  escape: (value: string) => string,
  now = Date.now(),
) {
  const active = campaigns?.filter((campaign) => campaign.expiresAt > now);
  const bookings = new Map(active?.map((c) => [c.site, c]));
  const inventory = BILLBOARD_SITES.map((site) => {
    const booking = bookings.get(site.id);
    const sample = booking ?? sampleBillboard(site.id, now);
    const colors = BILLBOARD_COLORS[sample.theme];
    return (
      '<article class="ad-placement">' +
      '<div class="ad-art" style="--ad-bg:' +
      colors.bg +
      ';--ad-ink:' +
      colors.ink +
      ';--ad-accent:' +
      colors.accent +
      '">' +
      '<span>' +
      (booking ? 'Sponsored' : 'House ad') +
      '</span><b>' +
      escape(sample.brand) +
      '</b><small>' +
      escape(sample.line) +
      '</small></div>' +
      '<div class="ad-info"><div class="ad-overline"><span>' +
      site.id +
      ' / ' +
      site.district +
      '</span><span class="ad-status' +
      (booking ? ' is-live' : '') +
      '">' +
      (!active ? 'Checking' : booking ? 'Booked' : 'Available') +
      '</span></div>' +
      '<h3>' +
      site.name +
      '</h3><p>' +
      site.format +
      ' · ' +
      site.width +
      ' × ' +
      site.height +
      ' m' +
      (booking ? ' · Ends ' + label.format(booking.expiresAt) + ' UTC' : '') +
      '</p>' +
      '<button data-action="billboard-map" data-target="' +
      site.id +
      '">Locate on map <span aria-hidden="true">↗</span></button>' +
      (admin && active ? editor(site.id, booking, escape) : '') +
      '</div></article>'
    );
  });
  return (
    '<div class="ad-directory"><div class="section-heading"><span class="eyebrow">VIBE COAST / OUTDOOR MEDIA</span>' +
    '<h2>Billboards</h2><p>Browse advertising placements along the coast. To ask about booking, give the district operator the placement code.</p></div>' +
    '<div class="ad-summary" role="status">' +
    (active
      ? BILLBOARD_SITES.length - active.length + ' available of ' + BILLBOARD_SITES.length + ' placements'
      : 'Waiting for the live inventory…') +
    '</div><div class="ad-grid">' +
    inventory.join('') +
    '</div></div>'
  );
}

function editor(
  site: BillboardId,
  campaign: BillboardCampaign | undefined,
  escape: (value: string) => string,
) {
  return (
    '<details class="ad-edit"><summary>' +
    (campaign ? 'Manage campaign' : 'Publish a campaign') +
    '</summary>' +
    '<form data-billboard-campaign="' +
    site +
    '">' +
    '<label>Company<input name="brand" value="' +
    escape(campaign?.brand ?? '') +
    '" maxlength="' +
    BILLBOARD_MAX_BRAND +
    '" required></label>' +
    '<label>Ad copy<input name="line" value="' +
    escape(campaign?.line ?? '') +
    '" maxlength="' +
    BILLBOARD_MAX_LINE +
    '" required></label>' +
    '<div class="ad-form-pair"><label>Look<select name="theme">' +
    BILLBOARD_THEMES.map(
      (theme) =>
        '<option' +
        (theme === campaign?.theme ? ' selected' : '') +
        ' value="' +
        theme +
        '">' +
        theme +
        '</option>',
    ).join('') +
    '</select></label>' +
    '<label>Days live<input name="days" type="number" min="1" max="' +
    BILLBOARD_MAX_DAYS +
    '" value="30" required></label></div>' +
    '<div class="ad-actions"><button class="primary" type="submit">Publish campaign</button>' +
    (campaign
      ? '<button type="button" data-action="billboard-clear" data-target="' + site + '">End campaign</button>'
      : '') +
    '</div></form></details>'
  );
}
