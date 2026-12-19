import { SocialPlatform } from "@lib/types";
import { AiOutlineTwitter } from "react-icons/ai";
import { BsGithub } from "react-icons/bs";
import { HiMail } from "react-icons/hi";

const socialMedia: SocialPlatform[] = [
  {
    title: "Twitter",
    Icon: AiOutlineTwitter,
    url: "https://twitter.com/intent/follow?screen_name=SportsDataverse",
  },
  {
    title: "Github",
    Icon: BsGithub,
    url: "https://github.com/sportsdataverse",
  },
  {
    title: "Mail",
    Icon: HiMail,
    url: "mailto:sportsdataverse@gmail.com",
  },
];

export default socialMedia;
