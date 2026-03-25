export declare const transportTools: ({
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            line_id?: undefined;
            from?: undefined;
            to?: undefined;
            time?: undefined;
            time_is?: undefined;
            lat?: undefined;
            lon?: undefined;
            radius?: undefined;
            road?: undefined;
            query?: undefined;
            modes?: undefined;
        };
        required?: undefined;
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            line_id: {
                type: string;
                description: string;
            };
            from?: undefined;
            to?: undefined;
            time?: undefined;
            time_is?: undefined;
            lat?: undefined;
            lon?: undefined;
            radius?: undefined;
            road?: undefined;
            query?: undefined;
            modes?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            from: {
                type: string;
                description: string;
            };
            to: {
                type: string;
                description: string;
            };
            time: {
                type: string;
                description: string;
            };
            time_is: {
                type: string;
                enum: string[];
                description: string;
            };
            line_id?: undefined;
            lat?: undefined;
            lon?: undefined;
            radius?: undefined;
            road?: undefined;
            query?: undefined;
            modes?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            lat: {
                type: string;
                description: string;
            };
            lon: {
                type: string;
                description: string;
            };
            radius: {
                type: string;
                description: string;
            };
            line_id?: undefined;
            from?: undefined;
            to?: undefined;
            time?: undefined;
            time_is?: undefined;
            road?: undefined;
            query?: undefined;
            modes?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            road: {
                type: string;
                description: string;
            };
            line_id?: undefined;
            from?: undefined;
            to?: undefined;
            time?: undefined;
            time_is?: undefined;
            lat?: undefined;
            lon?: undefined;
            radius?: undefined;
            query?: undefined;
            modes?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            query: {
                type: string;
                description: string;
            };
            modes: {
                type: string;
                description: string;
            };
            line_id?: undefined;
            from?: undefined;
            to?: undefined;
            time?: undefined;
            time_is?: undefined;
            lat?: undefined;
            lon?: undefined;
            radius?: undefined;
            road?: undefined;
        };
        required: string[];
    };
})[];
export declare function handleTransportTool(name: string, args: any): Promise<string>;
