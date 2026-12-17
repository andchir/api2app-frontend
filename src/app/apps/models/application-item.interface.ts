import { AppBlock } from './app-block.interface';
import { User } from '../../apis/models/user.interface';

export interface AppErrors {
    [apiUuid: string]: {[name: string]: string}
}

export interface ApplicationItem {
    id: number;
    name: string;
    uuid: string;
    shared: boolean;
    hidden: boolean;
    gridColumns: number;
    language: string;
    blocks: AppBlock[];
    user?: User;
    image?: string;
    uuid_embed?: string;
    tabs?: string[];
    maintenance?: boolean;
    vkAppId?: string;
    vkSecretKey?: string;
    vkServiceKey?: string;
    vkToken?: string;
    tgBotToken?: string;
    tgForwardToUserId?: number;
    tgKeyWord?: string;
    gupshupApiKey?: string;
    paymentEnabled?: boolean;
    advertising?: boolean;
    adultsOnly?: boolean;
    pricePerUse?: number;
    user_id?: number;
    viewCount?: number;
    slug?: string | null;
    appType?: 'no_code' | 'vibe_coding';
    initialPrompt?: string;
    vibeRevision?: string | null;
    vibeIframeHeight?: number;
    vibeApis?: {uuid: string; name: string | null}[];
}

export interface ApplicationShareRequestParams {
    appUuid: string;
    queryParamName: string;
    queryParamValue: string;
    isVkApp: boolean;
}

export interface ApplicationShareData {
    link: string;
    qrCode: string;
}
