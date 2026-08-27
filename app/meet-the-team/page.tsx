import type { Metadata } from 'next'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'

export const metadata: Metadata = {
  title: 'Meet the Team',
  description:
    'Meet the people behind the Irish Life Experience — founder Taryn Harrison, finance director Gerardo Barrera, and Waterford-born history teacher Mark Cooney.',
}

// Bios sourced verbatim from irishlifeexperience.com/meet-the-team/
const TEAM = [
  {
    name: 'Taryn Harrison',
    role: 'President & Founder',
    where: 'Polson, Montana',
    photo: '/images/team-taryn-harrison.png',
    bio: 'Hailing from Polson, Montana, Taryn was bitten by the travel bug at an early age. At sixteen, she had the opportunity to participate in a summer study-abroad program in Ireland. After graduating from college, Taryn served as a Peace Corps volunteer in Kyrgyzstan. Before being evacuated after 9/11, she worked in a small Muslim village teaching English to 5–11 graders. Upon returning to the States, she decided she needed a change of pace and moved to Ireland for a year, where she immersed herself in the tiny town of Camlough, County Armagh. Since her return to the States, Taryn has traveled to 28 different countries and has been taking high school students to Ireland for over 25 years. She has dedicated her life to sharing her knowledge and love for Ireland with young adults, combining education, travel, and fun. In her spare time she loves spending time with family and friends, hiking, running, singing, skiing, traveling, and cheering for Gonzaga basketball.',
  },
  {
    name: 'Gerardo Barrera',
    role: 'Finance Director',
    where: 'Massachusetts',
    photo: '/images/team-gerardo-barrera.png',
    bio: 'Gerardo began his journey in the travel industry 21-plus years ago when he joined as a Finance Director for StudentCity.com. He gradually became the Chief Financial Officer of the parent company, TUI Education North America, whose portfolio includes Brightspark, Educatours, Educational Tours, Jumpstreet, New Horizons, and Travel Adventures. He is also the co-founder of Go Blue Tours, Juniper Tours, and Landmark Educational Tours. Gerardo lives in Boston with his wife and two sons and loves to travel and ski in his spare time.',
  },
  {
    name: 'Mark Cooney',
    role: 'History Teacher',
    where: 'Waterford, Ireland',
    photo: '/images/team-mark-cooney.png',
    bio: 'Mark was born in Waterford Town, the home where the famous Waterford Crystal is made. He has been working with students for the last 21-plus years in his job with education, and his favorite pastime is the GAA (Gaelic Athletic Association). He loves all sports, but in particular his native sports of football and hurling. Mark has been involved with the Irish Life Experience for over a decade coaching traditional Irish sports. He loves the program and loves how the students engage in all activities and their willingness to learn each and every year. Mark is an avid music and film buff and also enjoys his down time with family and friends with cups of coffee and chats.',
  },
]

export default function TeamPage() {
  return (
    <main>
      <PageHero
        eyebrow="About Us"
        title={<>Meet the <em>Team</em></>}
        subtitle="With nearly 150 years of combined experience leading students around the world, our team has the knowledge and the know-how to make every summer unforgettable."
        image="/images/photo-1979.jpg"
        breadcrumb={[{ label: 'About Us', href: '/about-us/' }, { label: 'Meet the Team' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ilp-team-grid">
            {TEAM.map((m) => (
              <div className="ilp-member" key={m.name}>
                <div className="ilp-member-photo">
                  <Image src={m.photo} alt={`${m.name}, ${m.role}`} width={400} height={400} sizes="(max-width: 900px) 100vw, 33vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <h3>{m.name}</h3>
                <div className="ilp-member-role">{m.role} · {m.where}</div>
                <p>{m.bio}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <CtaBand />
    </main>
  )
}
