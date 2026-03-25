export declare const locationTools: ({
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            postcode: {
                type: string;
                description: string;
            };
            limit?: undefined;
            query?: undefined;
            country?: undefined;
            upcoming_only?: undefined;
            page?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            postcode: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            query?: undefined;
            country?: undefined;
            upcoming_only?: undefined;
            page?: undefined;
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
            limit: {
                type: string;
                description: string;
            };
            postcode?: undefined;
            country?: undefined;
            upcoming_only?: undefined;
            page?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            country: {
                type: string;
                enum: string[];
                description: string;
            };
            upcoming_only: {
                type: string;
                description: string;
            };
            postcode?: undefined;
            limit?: undefined;
            query?: undefined;
            page?: undefined;
        };
        required?: undefined;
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
            page: {
                type: string;
                description: string;
            };
            postcode?: undefined;
            limit?: undefined;
            country?: undefined;
            upcoming_only?: undefined;
        };
        required: string[];
    };
})[];
export declare function handleLocationTool(name: string, args: any): Promise<string>;
