# Design audit: AV Project Desk, Profound Technologies and Chester Springs AV

Updated with the Companies tab and the access fixes. Brief: `DESIGN-BRIEF.md` (topbar-split, paper surface, standard density, square chips, figures as a sentence, small multiples, square corners, postal label). Brand values and letter claims: `BRAND.md`. The reader is a salesperson or estimator deciding which projects to call this week, and whom.

| # | Decision | Reason |
|---|---|---|
| 1 | Filter bar under the header, list on the left, the selected record always open on the right | Per the brief. The reader goes down a list of calls and needs the contact without opening and closing anything |
| 2 | Poppins 400, 500 and 700 for everything | It is the client's own face (`BRAND.md`, fonts), so the skill's rule against defaulting to Poppins does not apply. Three weights carry the hierarchy; there is no second family |
| 3 | Headings, links, buttons and the filter bar in navy #0E4574 | The client's heading and button navy (`BRAND.md`, colors). 9.9:1 on white |
| 4 | The filter bar is a solid navy band on an otherwise white page | One block of brand color holds the controls together and keeps the two halves below it quiet. It is the only filled area apart from the label and the second logo |
| 5 | Logo green #96A83B is a fill only, with dark text on it (6.3:1). Small green text uses #66732A | The logo green fails for text on white. The darker step passes at 5.2:1, and 4.6:1 on the selected row |
| 6 | Logo blue #4F7FA7 is used for chart marks and rules, never for small text | It does not reach 4.5:1 on white |
| 7 | Body text #3A3A3A, secondary text #6A6560, field outlines #8C857E | The client's body color is close to black. The greys are warmed to suit the paper surface. Secondary text is 5.8:1 on white and 5.2:1 on the selected row |
| 8 | White header with the Profound logo first. The Chester Springs AV logo sits at the far right on its own #173760 plate, marked "Also for" | That logo is cream and gold and the client has no version for light backgrounds. The plate is the store's own navy, and its position makes it second |
| 9 | White space or a white panel always separates the plate from the page navy | The two navies differ by only 1.2:1 and would look like a mistake side by side |
| 10 | Square corners everywhere | Per the brief. The client's buttons are pills, but the postal label is the signature and a label has square corners |
| 11 | The figures are one sentence under the title: leads, grade A, how many name a company, how many are new, how many are worked | Per the brief. No figure cards. The sentence answers "is there anything for me today" |
| 12 | Grade chips: A green fill, B ink fill, C light fill, D outline | Per the brief. The letter is always printed, so the grade does not depend on color, and all four survive black and white print |
| 13 | Each row leads with the street address in medium weight. The second line is the named tenant in ink, or the kind of work in grey when no tenant is named | Many rows are office alterations in the same few cities. The address and the company are what tell them apart |
| 14 | Size and stage share one column, with both sort controls in its header | Five columns cut the addresses short at 1440. Four let the address and city show |
| 15 | "First call" is a column, and a worked status replaces the role under it | Who to call is the reason for the list. Once a lead is worked, its status matters more than the role |
| 16 | Source is in the record and in a filter, not in the row | It does not change who gets called |
| 17 | Size is always followed by what it is: "declared cost", "sq ft" or "units". A District permit fee shows as a size band "judged by fee", and as a fee in the record | The fee is a city charge. Printed alone it would be read as the job value |
| 18 | The record opens with one name in large type, then everyone else on the record in a smaller second column | One call first. The others are there when the first does not answer |
| 19 | "Why now" is the second section, in the largest running text on the page | It is the sentence a caller says |
| 20 | Signature: a postal label for the chosen recipient, with heavy navy rules, the sender's logo and address, and a large ZIP | Per the brief. It shows who the letter goes to and prints alone on a 4 inch label |
| 21 | When the record lacks a street or ZIP, the label turns dashed and grey and says what is missing | Design firms on New York City filings come without an address, and contractors without a city or ZIP. An unfinished label should not look ready to post. The sender types the address under it once, and it is reused on every lead that names that company |
| 22 | The label takes the store's navy and logo when the letter is sent by Chester Springs AV | The sender is visible before anyone reads the letter |
| 23 | The sender switch shows only where the lead allows a store letter | Large jobs, new buildings, public owners and homes get the Profound letter only |
| 24 | Recipients that need care are listed with the reason and are never selected automatically | Property-holding companies, names shortened by the certificate and names too short to identify anyone are real but risky. The sender decides. A facility name is shown but is never a recipient, because it names a building |
| 25 | Public bids show "How to respond" in place of a letter | A bid is answered through its notice. A sales letter would be wrong |
| 26 | Small multiples on the Sources tab: one chart per source, one shared time axis, its own height, the busiest day printed, the counts in a table below | Per the brief. The blank right side of a chart shows which publishers run late. A shared height would flatten the small sources |
| 27 | One blue for all charts, a tooltip on every column, no legend | Each chart is one series with its name above it |
| 28 | Sources, Scoring and Services are ruled tables under a 2 px navy line, with no boxes | They are reference pages. Rules are enough |
| 29 | Source status uses a colored square and words. The square has a class of its own, `hmark` | Color is never the only signal. The old name, `st`, was the one that collapsed a table cell in an earlier build |
| 30 | Sample data banner in yellow under the header, and "Sample data" in the page title | Invented records must never pass as real. The yellow is used nowhere else |
| 31 | Below 1320 px the list takes slightly more than half. Below 1180 px the score number is hidden and the label moves under the recipients | The address is the first thing lost when the list is narrow. The score is still in the record |
| 32 | At 900 px and below the list stands alone and a record opens as a full screen with a 44 px close button. Filters fold behind one button | Two panes do not fit a phone |
| 33 | Form fields are 16 px on small screens, and everything a finger has to hit is at least 44 px high | iOS zooms the page on smaller field text. Measured on every tab, with the filters open and a record open |
| 34 | The password page is a large postal label: sender block, password field, second logo | It belongs to the same tool and shows nothing about the leads |
| 35 | Selection, caret, focus ring and scrollbar follow the palette. The ring is navy on white and white on navy, and is drawn inside controls that touch a neighbor or the edge of a scrolling box | Browser defaults would stand out. The ring is 9.9:1 or better on every control measured, and is never cut off |
| 36 | The only motion is the menu arrow, and it stops when reduced motion is set | Nothing else changes state in a way that needs explaining |
| 37 | Printing the page gives the filtered list without controls | It works as a call sheet |
| 38 | No gradients, shadows, emoji, icon tiles, rounded cards or left accent bars | Slop-check rules, and the label is loud enough |
| 39 | A Companies tab: one row per company, newest record first | It answers "who is active now". The same contractors and architects come back on many leads, and one call can cover several |
| 40 | Four columns: company, leads with best grade, places, latest record. The role and the phone sit under the name | Few companies have a phone on the record, so a phone column would be nearly empty. Four columns fit at 1000 px with a row open |
| 41 | A row opens in place to its leads, newest first, and each links to the lead. Several can stay open | The reader compares companies without losing their place. Back, or Close on a phone, returns to the same open row |
| 42 | Company names are joined only when they differ in case, punctuation, legal form or "the" | This is the rule the collector uses to match records. A looser match would join two firms that only sound alike, so the page says a firm can appear twice |
| 43 | Entities named for one property, public owners, facilities and names too short to read are left off that tab and counted in a line under it | Nobody calls them as a company. The count shows they were not lost |
| 44 | Role and state are plain select menus with live counts | Two single choices need no panel, and the phone's own picker works well for them |
| 45 | A lead opened by a link while the filters hide it says so and offers a reset | Dropping the reader's filters without asking would lose their work. Saying nothing would make the list look broken |
| 46 | The owner contact shows the record's own role text, and "Owner or manager" in filters. Letters to it say "if you or a tenant are planning" | The permit field can hold an owner, a manager or a broker and does not say which |
| 47 | A name the record cuts short is marked on the contact, the letter, the Companies tab and both lists of addresses | Publishers limit the length of the field. A letter to half a name should not go out unnoticed |
| 48 | Status lines say paused, what is shown meanwhile and when the next try is | "Rate limited" reads as a fault. A pause is normal, and the Sources tab says so |
| 49 | At 700 px and below, report tables become blocks with the column name beside each value. Short number tables stay tables | Wide tables scrolled sideways on a phone |
| 50 | The mailing button turns off when no company in the list has a street and a ZIP | An empty file looks like a fault |
| 51 | Text in the list wraps and is never cut with an ellipsis. "Contractor, phone" stands for the general contractor with a phone on the record | The address and the company are the reason the row is there. Short words keep most rows at two or three lines |
| 52 | The Scoring tab says under a group when each lead takes one line of it. That note appears only when the current pull shows it to be true | Fit is now a ladder. Counting the lines per lead on each build keeps the sentence from going out of date |
| 53 | The worked example is the lead with the highest score. Each row names its group, and a "held at" row appears if the total falls outside 0 to 100 | The reader can add the column up and get the score shown |
| 54 | A share under half a percent prints as "under 1%" | "3 0%" reads as a contradiction |
| 55 | "Use judged from who owns the building" sits under Space when that is the basis. The space label is now "Apartment building" | Without this, leads judged by their owner showed no reason for their space |
| 56 | Permit and filing why-now lines name the AV the description lists: "The work includes a sound system and AV equipment." Nothing is added for demolition | The AV named in the scope is the strongest fit signal and belongs in the first thing a seller reads. Demolition removes that AV and scores nothing for it |
| 57 | The occupancy certificate line says the build is finished or nearly, and that rooms are often fitted out in the first weeks after the move | A certificate can come before the last work is done. "Often" is the honest word |
| 58 | Contractor emails from the license file show as mailto links on the record and on the Companies tab. At 900 px and below each link is 44 px high | The address, phone and email now come from the same file, and the note under the contractor says which of them it gave |
| 59 | When a name cut short ends mid-word, the fragment and any trailing "&", "and" or comma are dropped. The cut-name note stays | "To the team at ... Compa" looks careless. The note still asks the seller to check the full name |
| 60 | A public body that the record lists by its initials is written out. Letters to a public office say "your office" where a firm would get "your firm" | A letter should name the authority in full and should not call it a firm |
| 61 | Header figures leave out leads marked Do not contact and say how many are hidden. Each number stays on one line with its words | The grade chips hide those leads too, so the two now agree. A number alone at the end of a line reads as a stray |
| 62 | The mailing button counts mailing rows, from how many leads, and leaves out Not interested and Do not contact as the file does. The Scoring tab notes that its address rule counts leads | The two numbers count different things, and the tooltip promised rows the file would not hold |
| 63 | The Scoring tab's phone line says bids are left out there and gives the filter's count | Without the note, two counts that differ by the bids look like a mistake |
| 64 | "No company named" sorts last in both directions of the First call column | The rows worth calling should come first whichever way the column runs |
| 65 | The header's check time is the scan time from the source status, not the time the file was rescored | A rescore does not read the sources again |
