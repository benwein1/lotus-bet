# Age rating questionnaire — task t33

App Store Connect → **Age Rating → Edit**. Answer honestly. "Contests" and
"Simulated Gambling" are the two that matter.

| Question | Answer | Why |
| --- | --- | --- |
| **Contests** | **Yes — Infrequent/Mild** | Friends bet each other on outcomes. That is a contest, and saying otherwise would be the misrepresentation |
| **Simulated Gambling** | **None** | Simulated gambling means wagering with virtual currency. There is no currency here at all, virtual or otherwise |
| **Gambling** (the separate real-money question) | **No** | No money, no wallet, no payment processor |
| Alcohol, Tobacco, or Drug Use or References | **None** | |
| Profanity or Crude Humor | **Infrequent/Mild** | User-generated text between friends. Filtered, not sanitised |
| Violence (all categories) | **None** | |
| Sexual Content or Nudity | **None** | |
| Horror/Fear Themes · Mature/Suggestive Themes | **None** | |
| Medical/Treatment Information | **None** | |
| Unrestricted Web Access | **No** | The app opens no browser and renders no arbitrary URL |
| **User-Generated Content** | **Yes** | Comments, bet titles, display names, photos |
| **Age Assurance** | **Yes** | The app asks for a date of birth and the database refuses an account under 16 |

**App Store Connect computes the rating from those answers.** This sheet used to
say 12+, a tier Apple has since replaced: the ratings are now 4+, 9+, **13+, 16+
and 18+** ([announcement](https://developer.apple.com/news/?id=ks775ehf)). Expect
questions this table does not list, including Shared Location and Dating and
Relationships. Both are **No**: neither exists in the app.

**Do not under-declare to chase a lower rating.** Misrepresenting here is its
own violation, and the User-Generated Content answer in particular is what makes
the report/block moderation coherent rather than decorative.

## Set it to 16+

The questionnaire rates **content**; the terms set a **contractual minimum** of
16, and the database enforces it. While the tiers were 12+ and 17+ neither
matched, so which way to miss was a judgment call. There is a 16+ tier now. If
the computed rating comes out lower, raise it with the override on the same
screen, and the listing, the terms and the sign-up screen all say one number.
